package net.getMeStore.client;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import net.getMeStore.client.config.Env;
import net.getMeStore.client.config.UdsHandler;
import net.getMeStore.client.models.BatchDeleteResult;
import net.getMeStore.client.models.BatchGetResult;
import net.getMeStore.client.models.BatchPutResult;
import net.getMeStore.client.service.GetMeService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;

import static org.junit.jupiter.api.Assertions.*;

class ClientApplicationTests {
    private static final Duration TIMEOUT = Duration.ofSeconds(5);
    private final ObjectMapper mapper = new ObjectMapper();
    private final BlockingQueue<Request> requests = new LinkedBlockingQueue<>();
    private HttpServer server;
    private GetMeService client;
    private volatile int forcedStatus;

    private record Request(String method, String path, String query, String body, String contentType) {}

    @BeforeEach
    void startServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", this::handle);
        server.start();
        String baseUrl = "http://127.0.0.1:" + server.getAddress().getPort();
        UdsHandler transport = new UdsHandler() {
            @Override
            public WebClient webClient(String socketPath) {
                return WebClient.builder().baseUrl(baseUrl).build();
            }
        };
        client = new GetMeService(transport, new Env());
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
    }

    private void handle(HttpExchange exchange) throws IOException {
        String route = exchange.getRequestMethod() + " " + exchange.getRequestURI().getPath();
        requests.add(new Request(exchange.getRequestMethod(), exchange.getRequestURI().getPath(),
                exchange.getRequestURI().getRawQuery(),
                new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8),
                exchange.getRequestHeaders().getFirst("Content-Type")));
        int status = forcedStatus == 0 ? 200 : forcedStatus;
        String contentType = "text/plain";
        String body;
        if (forcedStatus != 0) {
            body = "core error";
        } else {
            body = switch (route) {
                case "GET /get" -> "{\"name\":\"Ada\"}";
                case "POST /put", "DELETE /delete", "DELETE /clearStore" -> "Success\n";
                case "POST /batch-get" -> "{\"found\":{\"key1\":\"007\"},\"notFound\":[\"missing\"],\"errors\":{\"key2\":\"read failed\"}}";
                case "POST /batch-put", "DELETE /batch-delete" -> "{\"successful\":1,\"failed\":{\"key2\":\"write failed\"}}";
                default -> null;
            };
            if (body == null) {
                status = 404;
                body = "unknown route";
            } else if (route.contains("/batch-")) {
                contentType = "application/json";
            }
        }
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", contentType);
        exchange.sendResponseHeaders(status, bytes.length);
        try (var output = exchange.getResponseBody()) {
            output.write(bytes);
        }
    }

    private Request request(String method, String path) throws InterruptedException {
        Request request = requests.poll(5, TimeUnit.SECONDS);
        assertNotNull(request, "Expected a request");
        assertEquals(method, request.method());
        assertEquals(path, request.path());
        return request;
    }

    private void assertJsonBody(Request request, String expected) throws IOException {
        assertEquals("application/json", request.contentType());
        assertEquals(mapper.readTree(expected), mapper.readTree(request.body()));
    }

    @Test
    void getAndDeleteEncodeSpecialKeys() throws Exception {
        String key = "user+admin &=/雪";
        assertEquals("{\"name\":\"Ada\"}", client.get(key).block(TIMEOUT));
        Request get = request("GET", "/get");
        assertEquals("key=" + key, URLDecoder.decode(get.query(), StandardCharsets.UTF_8));
        assertEquals("Success\n", client.delete(key).block(TIMEOUT));
        Request delete = request("DELETE", "/delete");
        assertEquals("key=" + key, URLDecoder.decode(delete.query(), StandardCharsets.UTF_8));
    }

    @Test
    void putUsesStringPayloadAndAcceptsTextSuccess() throws Exception {
        assertEquals("Success\n", client.put("profile", "{\"name\":\"Ada\"}").block(TIMEOUT));
        assertJsonBody(request("POST", "/put"),
                mapper.writeValueAsString(Map.of("key", "profile", "value", "{\"name\":\"Ada\"}")));
    }

    @Test
    void batchGetPostsKeysAndDecodesMissingKeysAndErrors() throws Exception {
        BatchGetResult result = client.batchGet(List.of("key1", "missing", "key2")).block(TIMEOUT);
        assertNotNull(result);
        assertEquals(Map.of("key1", "007"), result.getFound());
        assertEquals(List.of("missing"), result.getNotFound());
        assertEquals(Map.of("key2", "read failed"), result.getErrors());
        Request request = request("POST", "/batch-get");
        assertNull(request.query());
        assertJsonBody(request, "{\"keys\":[\"key1\",\"missing\",\"key2\"]}");
    }

    @Test
    void batchGetReadsLocalJsonFileBeforePosting(@TempDir Path directory) throws Exception {
        Path input = directory.resolve("keys.json");
        Files.writeString(input, "{\"keys\":[\"key1\",\"missing\"]}");
        assertNotNull(client.batchGet(input.toString()).block(TIMEOUT));
        Request request = request("POST", "/batch-get");
        assertNull(request.query());
        assertJsonBody(request, "{\"keys\":[\"key1\",\"missing\"]}");
    }

    @Test
    void missingBatchGetFileFailsWithoutSendingRequest(@TempDir Path directory) {
        assertThrows(RuntimeException.class,
                () -> client.batchGet(directory.resolve("missing.json").toString()).block(TIMEOUT));
        assertTrue(requests.isEmpty());
    }

    @Test
    void batchWritesDecodeCoreFailedFieldWithoutBreakingGetErrors() throws Exception {
        BatchPutResult put = client.batchPut("{\"key1\":\"value1\"}").block(TIMEOUT);
        assertNotNull(put);
        assertEquals(1, put.getSuccessful());
        assertEquals(Map.of("key2", "write failed"), put.getErrors());
        assertJsonBody(request("POST", "/batch-put"), "{\"key1\":\"value1\"}");
        BatchDeleteResult delete = client.batchDelete("{\"keys\":[\"key1\"]}").block(TIMEOUT);
        assertNotNull(delete);
        assertEquals(1, delete.getSuccessful());
        assertEquals(Map.of("key2", "write failed"), delete.getErrors());
        assertJsonBody(request("DELETE", "/batch-delete"), "{\"keys\":[\"key1\"]}");
        assertTrue(mapper.valueToTree(put).has("failed"));
        assertFalse(mapper.valueToTree(put).has("errors"));
    }

    @Test
    void clearUsesCoreEndpoint() throws Exception {
        assertEquals("Success\n", client.clearStore().block(TIMEOUT));
        Request request = request("DELETE", "/clearStore");
        assertEquals("", request.body());
        assertNull(request.query());
    }

    @Test
    void httpErrorsArePropagated() {
        forcedStatus = 404;
        WebClientResponseException error = assertThrows(WebClientResponseException.class,
                () -> client.get("missing").block(TIMEOUT));
        assertEquals(404, error.getStatusCode().value());
        forcedStatus = 400;
        error = assertThrows(WebClientResponseException.class,
                () -> client.batchGet(List.of()).block(TIMEOUT));
        assertEquals(400, error.getStatusCode().value());
    }
}
