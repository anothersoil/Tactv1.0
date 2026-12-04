package com.tact.yanyi.classroom;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

/** Online classroom client. No cloud keys, JS/native bridge, or local ASR model. */
public final class MainActivity extends Activity {
  private static final int MICROPHONE = 10, PICK_AUDIO = 11;
  private WebView web;
  private PermissionRequest pendingMic;
  private ValueCallback<Uri[]> pendingFile;
  private LinearLayout errorPanel;
  private ProgressBar progress;
  private String launchUrl;
  private boolean foreground;
  private boolean askingMic;

  private boolean trusted(Uri uri) {
    Uri base = Uri.parse(getString(R.string.classroom_url));
    return uri != null && "https".equals(uri.getScheme()) && base.getHost().equals(uri.getHost())
      && (uri.getPort() == -1 || uri.getPort() == 443) && uri.getUserInfo() == null;
  }
  private String suppliedLink(Intent intent) {
    Uri u = intent == null ? null : intent.getData();
    return trusted(u) && "/".equals(u.getPath()) && u.getEncodedFragment() != null
      && u.getEncodedFragment().startsWith("join=") ? u.toString() : null;
  }
  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    launchUrl = getPreferences(MODE_PRIVATE).getString("classroom", getString(R.string.classroom_url));
    String incoming = suppliedLink(getIntent());
    if (incoming != null) { launchUrl=incoming; getPreferences(MODE_PRIVATE).edit().putString("classroom",launchUrl).apply(); }
    FrameLayout root = new FrameLayout(this);
    root.setBackgroundColor(Color.WHITE);
    // Android 15 draws edge-to-edge. Keep web controls above system bars and keyboard.
    root.setOnApplyWindowInsetsListener((v,insets)->{v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets.consumeSystemWindowInsets();});
    web = new WebView(this); web.setBackgroundColor(Color.WHITE);
    WebSettings settings = web.getSettings();
    settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true);
    settings.setAllowFileAccess(false); settings.setAllowContentAccess(true);
    settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    settings.setMediaPlaybackRequiresUserGesture(true);
    settings.setUserAgentString(settings.getUserAgentString()+" TactAndroid/0.7.1");
    CookieManager.getInstance().setAcceptCookie(true);
    CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
    root.addView(web,new FrameLayout.LayoutParams(-1,-1));
    progress = new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
    FrameLayout.LayoutParams progressParams=new FrameLayout.LayoutParams(-1,6);root.addView(progress,progressParams);
    errorPanel=new LinearLayout(this);errorPanel.setOrientation(LinearLayout.VERTICAL);errorPanel.setPadding(40,80,40,40);errorPanel.setBackgroundColor(Color.WHITE);
    TextView message=new TextView(this);message.setText("暂时无法打开课堂\nClassroom unavailable\n\n请检查网络。课堂服务休眠后可能需要约一分钟启动。\nCheck your connection. The service may take a minute to wake up.");message.setTextSize(18);message.setTextColor(Color.rgb(30,70,55));errorPanel.addView(message);
    Button retry=new Button(this);retry.setText("重新打开 / Retry");retry.setOnClickListener(v->{errorPanel.setVisibility(View.GONE);web.loadUrl(launchUrl);});errorPanel.addView(retry);
    Button browser=new Button(this);browser.setText("用浏览器打开 / Open in browser");browser.setOnClickListener(v->{Intent i=new Intent(Intent.ACTION_VIEW,Uri.parse(launchUrl));i.addCategory(Intent.CATEGORY_BROWSABLE);try{startActivity(Intent.createChooser(i,"选择浏览器 / Choose a browser"));}catch(ActivityNotFoundException e){}});errorPanel.addView(browser);
    root.addView(errorPanel,new FrameLayout.LayoutParams(-1,-1));errorPanel.setVisibility(View.GONE);
    setContentView(root);
    web.setWebViewClient(new WebViewClient(){
      @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){
        if(trusted(request.getUrl()))return false;
        if(request.isForMainFrame()&&"https".equals(request.getUrl().getScheme()))try{startActivity(new Intent(Intent.ACTION_VIEW,request.getUrl()));}catch(ActivityNotFoundException ignored){}
        return true;
      }
      @Override public void onReceivedError(WebView view,WebResourceRequest request,WebResourceError error){if(request.isForMainFrame())errorPanel.setVisibility(View.VISIBLE);}
      @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap icon){denyPendingMic();progress.setVisibility(View.VISIBLE);}
      @Override public void onPageFinished(WebView view,String url){progress.setVisibility(View.GONE);CookieManager.getInstance().flush();}
      // Default WebView SSL handling cancels invalid certificates. Never bypass it.
    });
    web.setWebChromeClient(new WebChromeClient(){
      @Override public void onProgressChanged(WebView view,int value){progress.setProgress(value);}
      @Override public void onPermissionRequest(PermissionRequest request){
        boolean audioOnly=request.getResources().length==1&&PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(request.getResources()[0]);
        if(!foreground||!trusted(request.getOrigin())||!trusted(Uri.parse(web.getUrl()==null?"":web.getUrl()))||!audioOnly){request.deny();return;}
        denyPendingMic();pendingMic=request;
        if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)grantPendingMic();
        else {askingMic=true;requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},MICROPHONE);}
      }
      @Override public void onPermissionRequestCanceled(PermissionRequest request){if(pendingMic==request)pendingMic=null;}
      @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params){
        if(!trusted(Uri.parse(view.getUrl()==null?"":view.getUrl())))return false;
        if(pendingFile!=null)pendingFile.onReceiveValue(null);pendingFile=callback;
        Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT);pick.setType("audio/*");pick.addCategory(Intent.CATEGORY_OPENABLE);
        try{startActivityForResult(pick,PICK_AUDIO);}catch(ActivityNotFoundException e){pendingFile.onReceiveValue(null);pendingFile=null;Toast.makeText(MainActivity.this,"请直接录音 / Use the microphone",Toast.LENGTH_LONG).show();}return true;
      }
    });
    web.loadUrl(launchUrl);
  }
  private void denyPendingMic(){if(pendingMic!=null){pendingMic.deny();pendingMic=null;}}
  private void grantPendingMic(){if(pendingMic!=null){if(foreground&&trusted(pendingMic.getOrigin()))pendingMic.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});else pendingMic.deny();pendingMic=null;}}
  @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){super.onRequestPermissionsResult(request,permissions,results);if(request==MICROPHONE){askingMic=false;if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED){if(foreground)grantPendingMic();}else{denyPendingMic();Toast.makeText(this,"可在系统设置中允许麦克风，或用文字回答。 Allow microphone in Settings, or type your reply.",Toast.LENGTH_LONG).show();}}}
  @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request==PICK_AUDIO&&pendingFile!=null){Uri u=result==RESULT_OK&&data!=null?data.getData():null;pendingFile.onReceiveValue(u!=null&&"content".equals(u.getScheme())?new Uri[]{u}:null);pendingFile=null;}}
  @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);String link=suppliedLink(intent);if(link!=null){launchUrl=link;getPreferences(MODE_PRIVATE).edit().putString("classroom",link).apply();errorPanel.setVisibility(View.GONE);web.loadUrl(link);}}
  @Override protected void onResume(){super.onResume();foreground=true;if(web!=null)web.onResume();if(pendingMic!=null&&!askingMic&&checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)grantPendingMic();}
  @Override protected void onPause(){foreground=false;if(!askingMic){denyPendingMic();if(web!=null){web.evaluateJavascript("if(typeof endDictation==='function'&&voiceBusy){endDictation();voiceMessage='录音已停止，请重新开始。 Recording stopped. Start again.';render()}",null);web.onPause();}}super.onPause();}
  @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else new AlertDialog.Builder(this).setMessage("退出课堂？ Leave the classroom?").setPositiveButton("退出 / Leave",(d,w)->finish()).setNegativeButton("继续 / Stay",null).show();}
  @Override protected void onDestroy(){denyPendingMic();if(pendingFile!=null){pendingFile.onReceiveValue(null);pendingFile=null;}if(web!=null){web.stopLoading();web.destroy();}super.onDestroy();}
}
