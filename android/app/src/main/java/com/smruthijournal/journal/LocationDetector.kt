package com.smruthijournal.journal

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Address
import android.location.Geocoder
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.CancellationSignal
import android.util.Log
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.io.IOException
import java.util.Locale
import kotlin.coroutines.resume

/** Resolves a foreground journal location using Android's location and address providers. */
internal class LocationDetector(private val context: Context) {
    @SuppressLint("MissingPermission")
    suspend fun detect(): EntryLocation? {
        val precise = hasPermission(Manifest.permission.ACCESS_FINE_LOCATION)
        if (!precise && !hasPermission(Manifest.permission.ACCESS_COARSE_LOCATION)) return null

        val manager = context.getSystemService(LocationManager::class.java) ?: return null
        val providers = buildList {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) add(LocationManager.FUSED_PROVIDER)
            add(LocationManager.NETWORK_PROVIDER)
            if (precise) add(LocationManager.GPS_PROVIDER)
        }
        val provider = providers.firstOrNull {
            it in manager.allProviders && manager.isProviderEnabled(it)
        } ?: return null

        val location = try {
            withTimeoutOrNull(10_000) { currentLocation(manager, provider) }
        } catch (error: SecurityException) {
            Log.w("JournalLocation", "Location permission changed during lookup", error)
            null
        } ?: return null

        val address = withTimeoutOrNull(5_000) { resolveAddress(location) }
        val city = address?.locality?.trim()?.takeIf { it.isNotEmpty() }
        return EntryLocation(
            placeName = city?.take(160) ?: String.format(
                Locale.ROOT, "%.4f, %.4f", location.latitude, location.longitude,
            ),
            region = address?.adminArea.orEmpty().take(120),
            latitude = location.latitude,
            longitude = location.longitude,
        )
    }

    private fun hasPermission(permission: String): Boolean =
        ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

    @SuppressLint("MissingPermission")
    private suspend fun currentLocation(
        manager: LocationManager,
        provider: String,
    ): Location? = suspendCancellableCoroutine { continuation ->
        val cancellation = CancellationSignal()
        continuation.invokeOnCancellation { cancellation.cancel() }
        LocationManagerCompat.getCurrentLocation(
            manager, provider, cancellation, ContextCompat.getMainExecutor(context),
        ) { continuation.resume(it) }
    }

    @Suppress("DEPRECATION")
    private suspend fun resolveAddress(location: Location): Address? {
        if (!Geocoder.isPresent()) return null
        val geocoder = Geocoder(context, Locale.getDefault())
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            suspendCancellableCoroutine { continuation ->
                geocoder.getFromLocation(
                    location.latitude, location.longitude, 1,
                    object : Geocoder.GeocodeListener {
                        override fun onGeocode(addresses: MutableList<Address>) {
                            continuation.resume(addresses.firstOrNull())
                        }

                        override fun onError(errorMessage: String?) {
                            continuation.resume(null)
                        }
                    },
                )
            }
        } else {
            withContext(Dispatchers.IO) {
                try {
                    geocoder.getFromLocation(location.latitude, location.longitude, 1)?.firstOrNull()
                } catch (error: IOException) {
                    Log.d("JournalLocation", "Address lookup unavailable", error)
                    null
                }
            }
        }
    }
}
