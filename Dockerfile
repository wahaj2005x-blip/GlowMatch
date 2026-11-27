
FROM eclipse-temurin:21-jdk
WORKDIR /app
COPY GlowMatchApiServer.java .
RUN javac GlowMatchApiServer.java
CMD ["java", "GlowMatchApiServer"]
