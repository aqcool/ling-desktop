package com.aqcool.ling.mobile;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import android.webkit.WebView;

/** Reports from the composer whether it accepts an image paste (see LingWebView). */
@CapacitorPlugin(name = "ImagePaste")
public class ImagePastePlugin extends Plugin {

    @PluginMethod
    public void setEnabled(PluginCall call) {
        Boolean enabled = call.getBoolean("enabled");
        WebView webView = getBridge().getWebView();
        if (enabled == null || !(webView instanceof LingWebView)) {
            call.reject("enabled is required and the WebView must be LingWebView");
            return;
        }

        // Plugin methods are not on the main thread, and restartInput needs to be.
        getBridge().executeOnMainThread(() -> {
            boolean wasEnabled = ((LingWebView) webView).setImagePasteEnabled(enabled);
            call.resolve();
            if (enabled && !wasEnabled) {
                ((LingWebView) webView).restartInputConnection();
            }
        });
    }
}
