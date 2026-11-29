package com.mindvault.app

import android.content.Intent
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

    @PluginMethod
    fun dispatchScroll(call: PluginCall) {
        val x = call.getDouble("x")?.toFloat() ?: 0f
        val y = call.getDouble("y")?.toFloat() ?: 0f
        val deltaY = call.getDouble("deltaY")?.toFloat() ?: 0f
        val dispatched = MindVaultAccessibilityService.scroll(x, y, deltaY)
        val ret = JSObject().apply { put("dispatched", dispatched) }
        call.resolve(ret)
    }
}
