import React, { useEffect, useState } from 'react';

// NOTE: Once you install the plugin run: npm install @capacitor-community/admob
// You would uncomment the imports below:
// import { AdMob, BannerAdSize, BannerAdPosition, AdMobBannerSize } from '@capacitor-community/admob';

const AdMobBanner: React.FC = () => {
  const [isNative, setIsNative] = useState(false);

  useEffect(() => {
    // Check if we are running in a native environment (Android/iOS)
    // This usually checks window.Capacitor.isNative
    const checkNative = () => {
        const isCapacitor = (window as any).Capacitor?.isNativePlatform();
        setIsNative(!!isCapacitor);
    };
    checkNative();

    // --- REAL ADMOB IMPLEMENTATION GUIDE ---
    // 1. Install: npm install @capacitor-community/admob
    // 2. Uncomment this initialize function:
    /*
    const initializeAd = async () => {
       if ((window as any).Capacitor?.isNativePlatform()) {
           await AdMob.initialize({
               requestTrackingAuthorization: true,
               testingDevices: ['YOUR_TEST_DEVICE_ID'],
               initializeForTesting: true,
           });

           await AdMob.showBanner({
               adId: 'ca-app-pub-YOUR_AD_UNIT_ID', // Replace with your AdMob Banner ID
               adSize: BannerAdSize.ADAPTIVE_BANNER,
               position: BannerAdPosition.BOTTOM_CENTER,
               margin: 0, 
               isTesting: true // Set to false for production
           });
       }
    };
    initializeAd();
    */

    // Cleanup on unmount
    return () => {
        // if ((window as any).Capacitor?.isNativePlatform()) { AdMob.hideBanner(); }
    };
  }, []);

  // If we are on web (not native), we show a placeholder to visualize the space
  // If we are native, the AdMob plugin draws OVER the webview, so we just keep the spacer div
  return (
    <div className="w-full h-[60px] bg-black border-t border-zinc-800 flex items-center justify-center shrink-0 z-50">
      {!isNative ? (
        <div className="text-zinc-600 text-xs font-mono border border-zinc-700 border-dashed px-4 py-2 rounded">
          ADVERTISEMENT SPACE (60px)
        </div>
      ) : (
        <div className="w-full h-full bg-transparent">
            {/* The native ad renders on top of this transparent div */}
        </div>
      )}
    </div>
  );
};

export default AdMobBanner;