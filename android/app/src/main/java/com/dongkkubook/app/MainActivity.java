package com.dongkkubook.app;

import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // 무대가 초당 60장을 그리므로 화면도 60Hz로 요청함. 90Hz면 간격이 고르지 않음. 시스템이 거절할 수 있음
        WindowManager.LayoutParams window = getWindow().getAttributes();
        window.preferredRefreshRate = 60;
        getWindow().setAttributes(window);
    }
}
