package edu.citu.tarsiq;

import edu.citu.tarsiq.TarsIQApplication;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertNotNull;

class TarsIQApplicationTests {

    @Test
    void applicationClassLoads() {
        assertNotNull(TarsIQApplication.class);
    }
}

