package net.getMeStore.client.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import net.getMeStore.client.config.Env;
import net.getMeStore.client.config.UdsHandler;
import net.getMeStore.client.models.AppendRequestPayload;
import org.springframework.http.MediaType;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import net.getMeStore.client.models.BatchGetResult;
import net.getMeStore.client.models.BatchPutResult;
import net.getMeStore.client.models.BatchDeleteResult;

public class GetMeService {

    WebClient udsWebClient;
    Env env;

    ObjectMapper objectMapper;

    public GetMeService(UdsHandler udsHandler, Env env) {
        this.env = env;
        this.objectMapper = new ObjectMapper();
        this.udsWebClient = udsHandler.webClient(env.getSocketPath());
    }

    public Mono<String> get(String key) {
        return udsWebClient
                .get()
                .uri(uriBuilder -> uriBuilder.path("/get").queryParam("key", "{key}").build(key))
                .retrieve()
                .bodyToMono(String.class);
    }

    /** Reads a local JSON file containing a keys array and posts it to the core. */
    public Mono<BatchGetResult> batchGet(String jsonPath) {
        return Mono.fromCallable(() -> Files.readString(Path.of(jsonPath)))
                .subscribeOn(Schedulers.boundedElastic())
                .flatMap(this::batchGetPayload);
    }

    /** Retrieves keys using the core's POST /batch-get endpoint. */
    public Mono<BatchGetResult> batchGet(List<String> keys) {
        return batchGetPayload(Map.of("keys", keys));
    }

    private Mono<BatchGetResult> batchGetPayload(Object payload) {
        return udsWebClient
                .post()
                .uri("/batch-get")
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(payload)
                .retrieve()
                .bodyToMono(BatchGetResult.class);
    }

    public Mono<String> put(String key, String value) throws JsonProcessingException {
        return udsWebClient
                .post()
                .uri(uriBuilder -> uriBuilder.path("/put").build())
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(objectMapper.writeValueAsString(new AppendRequestPayload(key, value)))
                .retrieve()
                .bodyToMono(String.class);
    }

    public Mono<BatchPutResult> batchPut(String jsonPayload) {
        return udsWebClient
                .post()
                .uri(uriBuilder -> uriBuilder.path("/batch-put").build())
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(jsonPayload)
                .retrieve()
                .bodyToMono(BatchPutResult.class);
    }

    public Mono<String> delete (String key) {
        return udsWebClient
                .delete()
                .uri(uriBuilder -> uriBuilder.path("/delete").queryParam("key", "{key}").build(key))
                .retrieve()
                .bodyToMono(String.class);
    }

    public Mono<BatchDeleteResult> batchDelete(String jsonPayload) {
        return udsWebClient
                .method(org.springframework.http.HttpMethod.DELETE)
                .uri(uriBuilder -> uriBuilder.path("/batch-delete").build())
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(jsonPayload)
                .retrieve()
                .bodyToMono(BatchDeleteResult.class);
    }

    public Mono<String> clearStore() {
        return udsWebClient
                .delete()
                .uri(
                uriBuilder -> uriBuilder.path("/clearStore").build())
                .retrieve()
                .bodyToMono(String.class);
    }
}
