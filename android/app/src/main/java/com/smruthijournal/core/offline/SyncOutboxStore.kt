package com.smruthijournal.core.offline

import android.content.ContentValues
import java.util.UUID

internal data class OutboxOp(
    val seq: Long = 0L,
    val opId: String = "op-${UUID.randomUUID()}",
    val method: String,
    val path: String,
    val bodyJson: String? = null,
    val createdAtMs: Long = System.currentTimeMillis(),
)

/** Persistent FIFO queue of HTTP mutations waiting to replay against FastAPI. */
internal interface OutboxStore {
    fun enqueue(method: String, path: String, bodyJson: String? = null): OutboxOp
    fun listPending(): List<OutboxOp>
    fun count(): Int
    fun remove(opId: String)
}

internal class SqliteOutboxStore(private val db: LocalDatabase) : OutboxStore {
    override fun enqueue(method: String, path: String, bodyJson: String?): OutboxOp {
        val op = OutboxOp(
            method = method.uppercase(),
            path = path,
            bodyJson = bodyJson,
        )
        val values = ContentValues().apply {
            put("op_id", op.opId)
            put("method", op.method)
            put("path", op.path)
            if (op.bodyJson != null) put("body_json", op.bodyJson) else putNull("body_json")
            put("created_at_ms", op.createdAtMs)
        }
        val seq = db.writableDatabase.insertOrThrow("sync_outbox", null, values)
        return op.copy(seq = seq)
    }

    override fun listPending(): List<OutboxOp> {
        val cursor = db.readableDatabase.query(
            "sync_outbox",
            arrayOf("seq", "op_id", "method", "path", "body_json", "created_at_ms"),
            null,
            null,
            null,
            null,
            "seq ASC",
        )
        val result = mutableListOf<OutboxOp>()
        cursor.use { c ->
            while (c.moveToNext()) {
                result += OutboxOp(
                    seq = c.getLong(0),
                    opId = c.getString(1),
                    method = c.getString(2),
                    path = c.getString(3),
                    bodyJson = if (c.isNull(4)) null else c.getString(4),
                    createdAtMs = c.getLong(5),
                )
            }
        }
        return result
    }

    override fun count(): Int {
        val cursor = db.readableDatabase.rawQuery("SELECT COUNT(*) FROM sync_outbox", null)
        return cursor.use { c -> if (c.moveToFirst()) c.getInt(0) else 0 }
    }

    override fun remove(opId: String) {
        db.writableDatabase.delete("sync_outbox", "op_id = ?", arrayOf(opId))
    }
}
