package com.smruthijournal.media

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.util.Log
import androidx.core.content.ContextCompat

/** Read original gallery bytes when Android grants access to embedded GPS. */
internal object GalleryPhotoReader {
    fun needsLocationPermission(context: Context): Boolean =
        Build.VERSION.SDK_INT >= 29 && ContextCompat.checkSelfPermission(
            context, Manifest.permission.ACCESS_MEDIA_LOCATION,
        ) != PackageManager.PERMISSION_GRANTED

    fun read(context: Context, uri: Uri): ByteArray? {
        val resolver = context.contentResolver
        if (Build.VERSION.SDK_INT >= 29 && !needsLocationPermission(context) && uri.authority == MediaStore.AUTHORITY) {
            try {
                return resolver.openInputStream(MediaStore.setRequireOriginal(uri))?.use { it.readBytes() }
            } catch (error: Exception) {
                // Some picker providers cannot expose an original even with permission.
                Log.w("SmruthiMedia", "Gallery provider could not expose original metadata", error)
            }
        }
        return resolver.openInputStream(uri)?.use { it.readBytes() }
    }
}
