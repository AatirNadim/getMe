
package net.getMeStore.client.models;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.Map;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;


@Data
@NoArgsConstructor
@AllArgsConstructor
public class BatchDeleteResult {
    // number of keys that were successfully deleted from the store
    private Integer successful;
    
    // key is the key that failed to delete, value is the error message
    @JsonProperty("failed")
    private Map<String, String> errors;
}
