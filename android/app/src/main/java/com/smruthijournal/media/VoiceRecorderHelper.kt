package com.smruthijournal.media

import android.content.Context
import android.media.MediaRecorder
import android.os.Build
import java.io.File

internal data class RecordedAudio(
    val filename: String,
    val bytes: ByteArray,
    val durationSeconds: Double,
)

/** Lightweight MediaRecorder wrapper capturing AAC .m4a voice notes into cacheDir. */
internal class VoiceRecorderHelper(private val context: Context) {
    private var recorder: MediaRecorder? = null
    private var activeFile: File? = null
    private var startedAtMs: Long = 0L

    fun start(): Boolean {
        stopSilently()
        val file = File(context.cacheDir, "voice_${System.currentTimeMillis()}.m4a")
        val rec = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            MediaRecorder(context)
        } else {
            @Suppress("DEPRECATION")
            MediaRecorder()
        }
        return runCatching {
            rec.setAudioSource(MediaRecorder.AudioSource.MIC)
            rec.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            rec.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            rec.setAudioEncodingBitRate(96_000)
            rec.setAudioSamplingRate(44_100)
            rec.setOutputFile(file.absolutePath)
            rec.prepare()
            rec.start()
            recorder = rec
            activeFile = file
            startedAtMs = System.currentTimeMillis()
            true
        }.getOrElse {
            runCatching { rec.release() }
            file.delete()
            false
        }
    }

    fun stop(): RecordedAudio? {
        val rec = recorder ?: return null
        val file = activeFile
        val elapsedSec = ((System.currentTimeMillis() - startedAtMs).coerceAtLeast(500L)) / 1000.0
        recorder = null
        activeFile = null
        runCatching {
            rec.stop()
            rec.release()
        }.onFailure {
            runCatching { rec.release() }
        }
        if (file == null || !file.exists()) return null
        val bytes = file.readBytes()
        val name = file.name
        file.delete()
        return if (bytes.isEmpty()) null else RecordedAudio(name, bytes, elapsedSec)
    }

    fun stopSilently() {
        val rec = recorder
        recorder = null
        runCatching {
            rec?.stop()
            rec?.release()
        }
        activeFile?.delete()
        activeFile = null
    }
}
