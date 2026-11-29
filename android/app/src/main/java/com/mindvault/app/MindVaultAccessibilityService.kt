package com.mindvault.app

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Context
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.LayerDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.widget.FrameLayout

class MindVaultAccessibilityService : AccessibilityService() {

    private var windowManager: WindowManager? = null
    private var cursorView: FrameLayout? = null
    private var cursorInnerRing: View? = null
    private var cursorDot: View? = null
    private var cursorParams: WindowManager.LayoutParams? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
        setupCursorOverlay()
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // Active window observation
    }

    override fun onInterrupt() {
        // Handle interruption
    }

    override fun onDestroy() {
        super.onDestroy()
        removeCursorOverlay()
        if (instance == this) {
            instance = null
        }
    }

    private fun setupCursorOverlay() {
        mainHandler.post {
            try {
                windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager

                val sizeDp = 36
                val density = resources.displayMetrics.density
                val sizePx = (sizeDp * density).toInt()

                val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
                } else {
                    WindowManager.LayoutParams.TYPE_PHONE
                }

                cursorParams = WindowManager.LayoutParams(
                    sizePx,
                    sizePx,
                    layoutType,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                            WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                            WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                    PixelFormat.TRANSLUCENT
                ).apply {
                    gravity = Gravity.TOP or Gravity.START
                    x = 0
                    y = 0
                }

                cursorView = FrameLayout(this).apply {
                    visibility = View.GONE

                    // Inner circle
                    val dot = View(context).apply {
                        val shape = GradientDrawable().apply {
                            shape = GradientDrawable.OVAL
                            setColor(Color.parseColor("#4022D3EE")) // Cyan transparent
                            setStroke((3 * density).toInt(), Color.parseColor("#A5F3FC")) // Cyan glow border
                        }
                        background = shape
                    }
                    val dotParams = FrameLayout.LayoutParams(sizePx, sizePx)
                    addView(dot, dotParams)

                    cursorDot = dot
                }

                windowManager?.addView(cursorView, cursorParams)
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    /** Convert viewport CSS pixels to screen pixels for the Android gesture API. */
    private fun screenPoint(x: Float, y: Float): Pair<Float, Float> {
        val density = resources.displayMetrics.density
        val statusBarId = resources.getIdentifier("status_bar_height", "dimen", "android")
        val statusBarHeight = if (statusBarId > 0) resources.getDimensionPixelSize(statusBarId).toFloat() else 0f
        return Pair(x * density, y * density + statusBarHeight)
    }

    private fun removeCursorOverlay() {
        mainHandler.post {
            try {
                if (cursorView != null && windowManager != null) {
                    windowManager?.removeView(cursorView)
                    cursorView = null
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    fun moveCursor(x: Float, y: Float) {
        mainHandler.post {
            try {
                val view = cursorView ?: return@post
                val params = cursorParams ?: return@post
                val wm = windowManager ?: return@post

                val density = resources.displayMetrics.density
                val halfSize = (18 * density).toInt()

                val (screenX, screenY) = screenPoint(x, y)
                params.x = (screenX - halfSize).toInt()
                params.y = (screenY - halfSize).toInt()

                if (view.visibility != View.VISIBLE) {
                    view.visibility = View.VISIBLE
                }

                wm.updateViewLayout(view, params)
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    fun setCursorVisibility(visible: Boolean) {
        mainHandler.post {
            cursorView?.visibility = if (visible) View.VISIBLE else View.GONE
        }
    }

    fun dispatchClickAt(x: Float, y: Float): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return false

        val (screenX, screenY) = screenPoint(x, y)
        val clickPath = Path().apply {
            moveTo(screenX, screenY)
        }
        val stroke = GestureDescription.StrokeDescription(clickPath, 0, 50)
        val gesture = GestureDescription.Builder().addStroke(stroke).build()

        return dispatchGesture(gesture, object : GestureResultCallback() {
            override fun onCompleted(gestureDescription: GestureDescription?) {
                // Visual click pulse effect
                mainHandler.post {
                    cursorDot?.scaleX = 0.7f
                    cursorDot?.scaleY = 0.7f
                    cursorDot?.animate()?.scaleX(1.0f)?.scaleY(1.0f)?.setDuration(150)?.start()
                }
            }

            override fun onCancelled(gestureDescription: GestureDescription?) {
                // Cancelled
            }
        }, null)
    }

    /** Simulate the same finger-up/down swipe over the current target app. */
    fun dispatchScrollAt(x: Float, y: Float, deltaY: Float): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N || !deltaY.isFinite() || deltaY == 0f) return false
        val (screenX, screenY) = screenPoint(x, y)
        val screenHeight = resources.displayMetrics.heightPixels.toFloat()
        val distancePx = (deltaY * resources.displayMetrics.density).coerceIn(-screenHeight * 0.25f, screenHeight * 0.25f)
        val endY = (screenY - distancePx).coerceIn(0f, screenHeight - 1f)
        if (kotlin.math.abs(endY - screenY) < 8f) return false
        val swipePath = Path().apply {
            moveTo(screenX.coerceIn(0f, resources.displayMetrics.widthPixels - 1f), screenY.coerceIn(0f, screenHeight - 1f))
            lineTo(screenX.coerceIn(0f, resources.displayMetrics.widthPixels - 1f), endY)
        }
        val stroke = GestureDescription.StrokeDescription(swipePath, 0, 65)
        return dispatchGesture(GestureDescription.Builder().addStroke(stroke).build(), null, null)
    }

    companion object {
        @Volatile
        var instance: MindVaultAccessibilityService? = null
            private set

        fun isServiceRunning(): Boolean = instance != null

        fun click(x: Float, y: Float): Boolean {
            return instance?.dispatchClickAt(x, y) ?: false
        }

        fun scroll(x: Float, y: Float, deltaY: Float): Boolean {
            return instance?.dispatchScrollAt(x, y, deltaY) ?: false
        }

        fun updateCursor(x: Float, y: Float) {
            instance?.moveCursor(x, y)
        }

        fun showCursor(visible: Boolean) {
            instance?.setCursorVisibility(visible)
        }
    }
}
