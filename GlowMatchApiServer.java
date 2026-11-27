import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class GlowMatchApiServer {
    private static final int PORT = resolvePort();
    private static final String GEMINI_MODEL = "gemini-2.5-flash";
    private static final HttpClient CLIENT = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(20))
            .build();

    public static void main(String[] args) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress("0.0.0.0", PORT), 0);
        server.createContext("/api/health", GlowMatchApiServer::handleHealth);
        server.createContext("/api/analyze-look", GlowMatchApiServer::handleAnalyzeLook);
        server.setExecutor(null);
        server.start();
        System.out.println("GlowMatch API Server listening on port: " + PORT);
        System.out.println("Gemini key detected: " + hasApiKey());
    }

    private static int resolvePort() {
        String envPort = System.getenv("PORT");
        if (envPort != null && !envPort.isBlank()) {
            try {
                return Integer.parseInt(envPort.trim());
            } catch (NumberFormatException ignored) {
            }
        }
        return 8080;
    }

    private static String getApiKey() {
        String key = System.getenv("GEMINI_API_KEY");
        if (key == null || key.isBlank()) key = System.getProperty("GEMINI_API_KEY");
        return key == null ? "" : key.trim();
    }

    private static boolean hasApiKey() {
        return !getApiKey().isBlank();
    }

    private static void addCors(Headers headers) {
        headers.set("Access-Control-Allow-Origin", "*");
        headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
        headers.set("Access-Control-Max-Age", "86400");
        headers.set("Content-Type", "application/json; charset=UTF-8");
    }

    private static void handleHealth(HttpExchange exchange) throws IOException {
        addCors(exchange.getResponseHeaders());
        if ("OPTIONS".equalsIgnoreCase(exchange.getRequestMethod())) {
            exchange.sendResponseHeaders(204, -1);
            exchange.close();
            return;
        }
        if (!"GET".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        boolean enabled = hasApiKey();
        String status = enabled ? "Gemini API key detected" : "Gemini API key missing";
        sendJson(exchange, 200, "{\"status\":\"ok\",\"geminiEnabled\":" + enabled
                + ",\"geminiStatus\":\"" + jsonEscape(status) + "\"}");
    }

    private static void handleAnalyzeLook(HttpExchange exchange) throws IOException {
        addCors(exchange.getResponseHeaders());
        if ("OPTIONS".equalsIgnoreCase(exchange.getRequestMethod())) {
            exchange.sendResponseHeaders(204, -1);
            exchange.close();
            return;
        }
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }

        try {
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            String image = readJsonString(body, "imageBase64");
            String mime = readJsonString(body, "mimeType");
            String occasion = readJsonString(body, "occasion");
            String stylePreference = readJsonString(body, "stylePreference");

            if (image == null || image.isBlank()) {
                sendJson(exchange, 400, "{\"error\":\"يرجى إرفاق صورة قطعة الملابس\"}");
                return;
            }
            if (mime == null || !mime.matches("image/(jpeg|jpg|png|webp|gif)")) {
                mime = "image/jpeg";
            } else if ("image/jpg".equalsIgnoreCase(mime)) {
                mime = "image/jpeg";
            }
            if (occasion == null || occasion.isBlank()) {
                occasion = "إطلالة أنيقة";
            }
            if (image.length() > 12_000_000) {
                sendJson(exchange, 413, "{\"error\":\"حجم الصورة كبير. اختاري صورة أصغر.\"}");
                return;
            }
            String key = getApiKey();
            if (key.isBlank()) {
                sendJson(exchange, 503, "{\"error\":\"مفتاح Gemini غير مضبوط. شغّلي السيرفر مع GEMINI_API_KEY.\"}");
                return;
            }

            String result = callGemini(key, image, mime, occasion, stylePreference);
            sendJson(exchange, 200, "{\"analysis\":\"" + jsonEscape(result) + "\",\"fallback\":false}");
        } catch (Exception ex) {
            String message = ex.getMessage() == null ? "Unknown error" : ex.getMessage();
            System.err.println("Analyze error: " + message);
            sendJson(exchange, 500, "{\"error\":\"تعذر تحليل الصورة عبر Gemini: " + jsonEscape(message) + "\"}");
        }
    }

    private static String callGemini(String apiKey, String base64, String mime, String occasion, String stylePreference) throws Exception {
        String styleInstruction = (stylePreference == null || stylePreference.isBlank())
                ? "لا توجد تفضيلات أسلوب محفوظة؛ اختاري ما ينسجم مع القطعة والمناسبة."
                : "تفضيل الأسلوب الذي اختارته المستخدمة هو: " + stylePreference
                    + ". اجعلي هذا التفضيل مرجعًا فعليًا في الألوان والقطع والإكسسوارات المقترحة، "
                    + "مع مراعاة القطعة المرفوعة والمناسبة وعدم فرضه إذا تعارض معهما.";

        String prompt = "أنتِ خبيرة تنسيق أزياء محتشمة وجمال في GlowMatch. حللي قطعة الملابس الظاهرة بالصورة "
                + "واقترحي إطلالة كاملة مناسبة لـ" + occasion + ". " + styleInstruction + " أجيبي بالعربية وبعناوين واضحة تشمل: "
                + "1) نوع القطعة وألوانها، 2) القطع المكملة والملابس المناسبة، 3) الحذاء، 4) الحقيبة، "
                + "5) الإكسسوارات، 6) المكياج، 7) تسريحة الشعر، 8) نصيحة نهائية. "
                + "اجعلي الاقتراحات متناسقة مع القطعة المرفوعة ولا تدّعي رؤية تفاصيل غير واضحة.";

        String cleanBase64 = base64.replaceAll("\\s", "");
        String requestBody = "{\"contents\":[{\"parts\":["
                + "{\"text\":\"" + jsonEscape(prompt) + "\"},"
                + "{\"inline_data\":{\"mime_type\":\"" + jsonEscape(mime)
                + "\",\"data\":\"" + cleanBase64 + "\"}}]}],"
                + "\"generationConfig\":{\"temperature\":0.7,\"maxOutputTokens\":2048}}";

        String url = "https://generativelanguage.googleapis.com/v1beta/models/" + GEMINI_MODEL
                + ":generateContent?key=" + apiKey;

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(60))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(requestBody, StandardCharsets.UTF_8))
                .build();

        HttpResponse<String> response = CLIENT.send(request,
                HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));

        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IOException("Gemini HTTP " + response.statusCode() + ": " + response.body());
        }

        String text = extractGeminiText(response.body());
        if (text == null || text.isBlank()) {
            throw new IOException("لم يرجع Gemini نص تحليل.");
        }
        return text;
    }

    private static String readJsonString(String json, String key) {
        if (json == null) return null;
        Pattern p = Pattern.compile("\"" + Pattern.quote(key)
                + "\"\\s*:\\s*\"((?:\\\\.|[^\"\\\\])*)\"");
        Matcher m = p.matcher(json);
        return m.find() ? jsonUnescape(m.group(1)) : null;
    }

    private static String extractGeminiText(String json) {
        if (json == null) return null;
        Pattern p = Pattern.compile("\"text\"\\s*:\\s*\"((?:\\\\.|[^\"\\\\])*)\"");
        Matcher m = p.matcher(json);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            if (out.length() > 0) out.append('\n');
            out.append(jsonUnescape(m.group(1)));
        }
        return out.length() == 0 ? null : out.toString();
    }

    private static String jsonEscape(String value) {
        if (value == null) return "";
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            switch (c) {
                case '"' -> out.append("\\\"");
                case '\\' -> out.append("\\\\");
                case '\n' -> out.append("\\n");
                case '\r' -> out.append("\\r");
                case '\t' -> out.append("\\t");
                default -> {
                    if (c < 0x20) out.append(String.format("\\u%04x", (int) c));
                    else out.append(c);
                }
            }
        }
        return out.toString();
    }

    private static String jsonUnescape(String value) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (c != '\\' || i + 1 >= value.length()) {
                out.append(c);
                continue;
            }
            char n = value.charAt(++i);
            switch (n) {
                case '"' -> out.append('"');
                case '\\' -> out.append('\\');
                case '/' -> out.append('/');
                case 'b' -> out.append('\b');
                case 'f' -> out.append('\f');
                case 'n' -> out.append('\n');
                case 'r' -> out.append('\r');
                case 't' -> out.append('\t');
                case 'u' -> {
                    if (i + 4 < value.length()) {
                        try {
                            out.append((char) Integer.parseInt(value.substring(i + 1, i + 5), 16));
                            i += 4;
                        } catch (NumberFormatException e) {
                            out.append('u');
                        }
                    } else {
                        out.append('u');
                    }
                }
                default -> out.append(n);
            }
        }
        return out.toString();
    }

    private static void sendJson(HttpExchange exchange, int status, String body) throws IOException {
        addCors(exchange.getResponseHeaders());
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream output = exchange.getResponseBody()) {
            output.write(bytes);
        } finally {
            exchange.close();
        }
    }
}
