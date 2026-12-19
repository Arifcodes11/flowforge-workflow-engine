# FlowForge backend - multi-stage, Java 21, non-root, bounded heap.
# Build context is this backend/ directory (see render.yaml / docker-compose.yml).

# ---- Build stage -------------------------------------------------------------
FROM eclipse-temurin:21-jdk AS build
WORKDIR /app
# Dependencies first so source-only changes reuse the Maven cache layer.
COPY .mvn/ .mvn/
COPY mvnw pom.xml ./
RUN sh mvnw -B -q dependency:go-offline || true
COPY src/ src/
RUN sh mvnw -B -DskipTests package

# ---- Runtime stage -----------------------------------------------------------
FROM eclipse-temurin:21-jre
WORKDIR /app

# curl only for the HEALTHCHECK; drop apt lists to keep the image small.
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl \
 && rm -rf /var/lib/apt/lists/* \
 && groupadd --system flowforge \
 && useradd --system --gid flowforge --home-dir /app flowforge

COPY --from=build /app/target/flowforge-backend-*.jar app.jar
RUN chown flowforge:flowforge app.jar
USER flowforge

# Render/Railway/Fly inject PORT; application.yml reads ${PORT:8080}.
EXPOSE 8080

# Heap bound so the container memory limit is respected on small instances.
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75.0"

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${PORT:-8080}/actuator/health" || exit 1

ENTRYPOINT ["java", "-jar", "app.jar"]
