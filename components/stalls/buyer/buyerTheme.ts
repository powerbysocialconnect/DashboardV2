export type BuyerTheme = "light" | "dark";

export const BUYER_THEME_KEY = "pixeo-buy-theme";

export function parseBuyerTheme(value: string | null | undefined): BuyerTheme {
  return value === "dark" ? "dark" : "light";
}

/**
 * Tiny synchronous script run before paint so a theme saved in localStorage
 * (even when no cookie exists yet) applies immediately without a flash.
 */
export const BUYER_THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(
  BUYER_THEME_KEY
)};var t=localStorage.getItem(k);if(t!=='dark'&&t!=='light'){var m=document.cookie.match(/(?:^|; )pixeo-buy-theme=(dark|light)/);t=m?m[1]:'light';}var els=document.querySelectorAll('.pc-buy');for(var i=0;i<els.length;i++){els[i].setAttribute('data-theme',t);}}catch(e){}})();`;
