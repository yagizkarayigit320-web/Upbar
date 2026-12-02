package com.antrenman.takip

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.time.TimeRangeFilter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.Period

/**
 * Adımları telefondaki Health Connect'ten okur. Google Fit, Samsung Health vb. uygulamalar adımlarını
 * Health Connect'e yazar. Sonuç JSON: {status: ok|noapp|update|permission|error, days: [{date, steps}], error}
 */
class HealthSteps(private val act: Activity) {
    fun interface Done {
        fun done(json: String)
    }

    companion object {
        const val REQ_PERMISSION = 4
        private const val PROVIDER = "com.google.android.apps.healthdata"
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val permissions = setOf(HealthPermission.getReadPermission(StepsRecord::class))

    private fun status(s: String, error: String? = null): String =
        JSONObject().put("status", s).apply { if (error != null) put("error", error) }.toString()

    /** Son 7 günün günlük adım sayıları */
    fun load(cb: Done) {
        when (HealthConnectClient.getSdkStatus(act)) {
            HealthConnectClient.SDK_UNAVAILABLE -> { cb.done(status("noapp")); return }
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> { cb.done(status("update")); return }
        }
        val client = HealthConnectClient.getOrCreate(act)
        scope.launch {
            try {
                val granted = client.permissionController.getGrantedPermissions()
                if (!granted.containsAll(permissions)) {
                    cb.done(status("permission"))
                    return@launch
                }
                val start = LocalDate.now().minusDays(6).atStartOfDay()
                val groups = withContext(Dispatchers.IO) {
                    client.aggregateGroupByPeriod(
                        AggregateGroupByPeriodRequest(
                            metrics = setOf(StepsRecord.COUNT_TOTAL),
                            timeRangeFilter = TimeRangeFilter.between(start, LocalDateTime.now()),
                            timeRangeSlicer = Period.ofDays(1)
                        )
                    )
                }
                val days = JSONArray()
                for (g in groups) {
                    days.put(JSONObject().put("date", g.startTime.toLocalDate().toString()).put("steps", g.result[StepsRecord.COUNT_TOTAL] ?: 0L))
                }
                cb.done(JSONObject().put("status", "ok").put("days", days).toString())
            } catch (e: Exception) {
                cb.done(status("error", e.message ?: "Adımlar okunamadı"))
            }
        }
    }

    /**
     * Health Connect izin ekranını açar. Android 14+ sürümlerinde bu normal bir sistem iznidir
     * (sonuç onRequestPermissionsResult ile gelir); öncesinde Health Connect uygulamasının ekranı açılır
     * (sonuç onActivityResult ile gelir).
     */
    fun requestPermission() {
        if (Build.VERSION.SDK_INT >= 34) {
            act.requestPermissions(permissions.toTypedArray(), REQ_PERMISSION)
            return
        }
        val intent = PermissionController.createRequestPermissionResultContract().createIntent(act, permissions)
        act.startActivityForResult(intent, REQ_PERMISSION)
    }

    /** Health Connect'i yüklemek / güncellemek için Play Store'u açar */
    fun openStore() {
        val uri = Uri.parse("market://details?id=$PROVIDER&url=healthconnect%3A%2F%2Fonboarding")
        try {
            act.startActivity(Intent(Intent.ACTION_VIEW, uri).setPackage("com.android.vending").putExtra("overlay", true).putExtra("callerId", act.packageName))
        } catch (e: Exception) {
            act.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$PROVIDER")))
        }
    }
}
