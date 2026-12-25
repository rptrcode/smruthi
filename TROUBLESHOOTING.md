# Troubleshooting Guide — ಸ್ಮೃತಿ (Smruthi)

Record resolved non-trivial bugs, dependency conflicts, Android/device quirks, and environment issues here using the structure **Symptoms → Root Cause → Fix → Prevention / Verification**.

---

## Android Gradle D8 `OutOfMemoryError: Java heap space` during multi-variant builds

- **Symptoms:** `./gradlew assembleDebug assembleRemote` fails in `:app:mergeExtDexDebug` / `:app:mergeExtDexRemote` with `ERROR: D8: java.lang.OutOfMemoryError: Java heap space` and a Gradle daemon warning that max heap is `512 MiB` / max metaspace is `384 MiB`.
- **Root Cause:** `android/gradle.properties` omitted `org.gradle.jvmargs`, leaving Gradle on its tiny 512 MiB default heap—insufficient for D8 dex merging across Compose + `androidx.biometric` and multiple build variants.
- **Fix:** Set `org.gradle.jvmargs=-Xmx2048m -XX:MaxMetaspaceSize=512m` in [android/gradle.properties](android/gradle.properties).
- **Prevention / Verification:** Keep `org.gradle.jvmargs` configured in `android/gradle.properties` and verify with `cd android && ./gradlew assembleDebug assembleRemote`.
