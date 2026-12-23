package dev.openebd.app

import android.os.Bundle
import android.os.SystemClock
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  @Volatile private var pronto = false
  @Volatile private var margemTopo = 0f
  @Volatile private var margemBase = 0f

  override fun onCreate(savedInstanceState: Bundle?) {
    // A abertura com o logo fica até a primeira tela estar desenhada, no máximo 5 segundos.
    val inicio = SystemClock.uptimeMillis()
    installSplashScreen().setKeepOnScreenCondition {
      !pronto && SystemClock.uptimeMillis() - inicio < 5000
    }
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.addJavascriptInterface(Ponte(), "OpenEBDAndroid")
    ViewCompat.setOnApplyWindowInsetsListener(webView) { view, insets ->
      val barras = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
      )
      val densidade = resources.displayMetrics.density
      margemTopo = barras.top / densidade
      margemBase = barras.bottom / densidade
      ViewCompat.onApplyWindowInsets(view, insets)
    }
  }

  /** O que a interface web pode pedir ao Android. Nada aqui acessa dados. */
  inner class Ponte {
    @JavascriptInterface
    fun pronto() {
      pronto = true
    }

    /** Ícones da barra de status e de navegação legíveis sobre o tema em uso. */
    @JavascriptInterface
    fun tema(escuro: Boolean) {
      runOnUiThread {
        WindowCompat.getInsetsController(window, window.decorView).apply {
          isAppearanceLightStatusBars = !escuro
          isAppearanceLightNavigationBars = !escuro
        }
      }
    }

    /** Barras do sistema em px de CSS, para WebViews antigos sem safe-area-inset. */
    @JavascriptInterface
    fun margemTopo(): Float = margemTopo

    @JavascriptInterface
    fun margemBase(): Float = margemBase
  }
}
