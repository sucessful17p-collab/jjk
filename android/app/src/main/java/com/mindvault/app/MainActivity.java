package com.mindvault.app;

import com.getcapacitor.BridgeActivity;
import com.google.firebase.FirebaseApp;
import com.google.firebase.appcheck.AppCheckProviderFactory;
import com.google.firebase.appcheck.FirebaseAppCheck;
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(android.os.Bundle savedInstanceState) {
    FirebaseApp.initializeApp(getApplicationContext());
    if (!FirebaseApp.getApps(this).isEmpty()) {
      FirebaseAppCheck appCheck = FirebaseAppCheck.getInstance();
      if (BuildConfig.DEBUG) {
        try {
          Class<?> debugFactory = Class.forName("com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory");
          AppCheckProviderFactory factory = (AppCheckProviderFactory) debugFactory.getMethod("getInstance").invoke(null);
          appCheck.installAppCheckProviderFactory(factory);
        } catch (ReflectiveOperationException error) {
          throw new IllegalStateException("Debug App Check provider is unavailable in this build.", error);
        }
      } else {
        appCheck.installAppCheckProviderFactory(PlayIntegrityAppCheckProviderFactory.getInstance());
      }
    }
    registerPlugin(NativeAIPlugin.class);
    registerPlugin(HandsFreeOverlayPlugin.class);
    super.onCreate(savedInstanceState);
  }
}
