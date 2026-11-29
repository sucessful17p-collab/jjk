package com.mindvault.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "HandsFreeOverlay")
class HandsFreeOverlayPlugin : Plugin() {

    @PluginMethod
    fun isAccessibilityEnabled(call: PluginCall) {
        val isRunning = MindVaultAccessibilityService.isServiceRunning()
        val ret = JSObject().apply {
            put("enabled", isRunning)
        }
        call.resolve(ret)
    }

    @PluginMethod
    fun openAccessibilitySettings(call: PluginCall) {
        val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
        context.startActivity(intent)
        call.resolve()
    }

    @PluginMethod
    fun hasOverlayPermission(call: PluginCall) {
        val hasPermission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            Settings.canDrawOverlays(context)
        } else {
            true
        }
        val ret = JSObject().apply {
            put("granted", hasPermission)
        }
        call.resolve(ret)
    }

    @PluginMethod
    fun requestOverlayPermission(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(context)) {
            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:${context.packageName}")
            ).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK
            }
            context.startActivity(intent)
        }
        call.resolve()
    }

    @PluginMethod
    fun updateCursor(call: PluginCall) {
        val x = call.getDouble("x")?.toFloat() ?: 0f
        val y = call.getDouble("y")?.toFloat() ?: 0f
        MindVaultAccessibilityService.updateCursor(x, y)
        call.resolve()
    }

    @PluginMethod
    fun showCursor(call: PluginCall) {
        val visible = call.getBoolean("visible") ?: true
        MindVaultAccessibilityService.showCursor(visible)
        call.resolve()
    }

    @PluginMethod
    fun dispatchClick(call: PluginCall) {
        val x = call.getDouble("x")?.toFloat() ?: 0f
        val y = call.getDouble("y")?.toFloat() ?: 0f
        val success = MindVaultAccessibilityService.click(x, y)
        val ret = JSObject().apply {
            put("dispatched", success)
        }
        call.resolve(ret)
    }
}
