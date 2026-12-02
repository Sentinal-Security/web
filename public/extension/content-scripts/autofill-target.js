(function(){function F(i){return i}var N=globalThis.browser?.runtime?.id?globalThis.browser:globalThis.chrome,h=N;function x(i){return i.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}var P={matches:["<all_urls>"],excludeMatches:["https://web-beta-orcin-33.vercel.app/*","https://sentinal-security.vercel.app/*","https://sentinel-control-green.vercel.app/*","http://localhost:3000/*","http://127.0.0.1:3000/*","http://localhost:3004/*","http://127.0.0.1:3004/*"],allFrames:!1,runAt:"document_idle",main(){let i=!1,o=0,a=null,r=null,p=null,E=null;function y(t){if(!t||t.disabled||t.readOnly)return!1;const n=window.getComputedStyle(t);if(n.display==="none"||n.visibility==="hidden"||n.opacity==="0")return!1;const l=t.getBoundingClientRect();return l.width>0&&l.height>0}function A(t,n){if(!(!t||n===void 0||n===null))try{t.focus();const l=Object.getPrototypeOf(t),e=Object.getOwnPropertyDescriptor(l,"value");e&&e.set?e.set.call(t,n):t.value=n,t.dispatchEvent(new Event("input",{bubbles:!0,cancelable:!0})),t.dispatchEvent(new Event("change",{bubbles:!0,cancelable:!0})),t.dispatchEvent(new Event("blur",{bubbles:!0,cancelable:!0}))}catch{}}function C(){const t=Array.from(document.querySelectorAll('input[type="password"], input#pass, input[name="pass"]')).filter(l=>y(l))[0]||null;let n=null;if(t&&t.form){const l=Array.from(t.form.querySelectorAll('input:not([type="password"]):not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="checkbox"])')).filter(e=>y(e));n=l.find(e=>{const s=(e.name+" "+e.id+" "+e.placeholder+" "+e.type+" "+(e.getAttribute("autocomplete")||"")).toLowerCase();return s.includes("email")||s.includes("user")||s.includes("login")||s.includes("account")||s.includes("phone")})||l[0]||null}if(n||(n=Array.from(document.querySelectorAll('input#email, input[name="email"], input[autocomplete="username"], input[autocomplete="email"], input[type="email"], input[name*="user" i], input[name*="login" i], input[name*="email" i], input[id*="email" i], input[id*="user" i], input[placeholder*="email" i], input[placeholder*="user" i]')).filter(l=>y(l))[0]||null),!n&&t){const l=Array.from(document.querySelectorAll('input:not([type="password"]):not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"])')).filter(e=>y(e));for(let e=l.length-1;e>=0;e--){const s=l[e];if(s.compareDocumentPosition(t)&Node.DOCUMENT_POSITION_FOLLOWING){n=s;break}}}return{usernameInput:n,passwordInput:t}}function k(t,n){const l=["#passwordNext button","#passwordNext",'button[name="login"]',"#loginbutton",'[data-testid*="royal-login" i]','[data-testid*="royal_login" i]','button[type="submit"]','input[type="submit"]','[role="button"][aria-label*="log in" i]','[role="button"][aria-label*="sign in" i]'],e=t||n?.closest("form, [role='dialog'], main, section, div")||document;for(const c of l){const d=e.querySelector(c);if(d)return d}const s=Array.from((t||document).querySelectorAll('button, [role="button"], input[type="button"]')).find(c=>{const d=((c.textContent||"")+" "+(c.getAttribute("value")||"")+" "+(c.getAttribute("aria-label")||"")).trim().toLowerCase();return/\b(sign in|log in|login|submit|continue|authorize)\b/.test(d)});return s||(t?t.querySelector('button:not([type="button"])'):null)}function g(){r&&r.parentNode&&r.parentNode.removeChild(r),r=null,p=null,E=null}function q(t){if(!p)return;const n=p.getElementById("sentinel-prompt-body");n&&(n.innerHTML=`
        <div class="approved-box">
          <div class="approved-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
          </div>
          <div>
            <div class="approved-title">Sentinel Approval Verified</div>
            <div class="approved-sub">Signing you in to ${x(t||"application")}...</div>
          </div>
        </div>
      `)}function U(t,n,l){if(window!==window.top)return;const e=t?.backendId||t?.id||t?.name||"default";if(r&&E===e)return;g(),E=e;const s=document.createElement("div");s.id="sentinel-iam-inpage-prompt",s.style.cssText="position: fixed !important; top: 20px !important; right: 20px !important; z-index: 2147483647 !important; pointer-events: auto !important;";const c=s.attachShadow({mode:"closed"});r=s,p=c;const d=t?.name||document.title||window.location.hostname,b=t?.vaultUsername||n?.email||"Sentinel Linked Account",f=t?.isVault?"Vault Autofill":"Zero-Trust SSO";c.innerHTML=`
        <style>
          * {
            box-sizing: border-box;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
          }
          .sentinel-card {
            width: 340px;
            background: rgba(12, 20, 36, 0.97);
            border: 1px solid rgba(56, 225, 255, 0.4);
            border-radius: 16px;
            padding: 16px;
            color: #f8fafc;
            box-shadow: 0 20px 45px rgba(2, 6, 23, 0.75), 0 0 25px rgba(56, 225, 255, 0.15);
            backdrop-filter: blur(14px);
            animation: sentinelSlideIn 0.22s cubic-bezier(0.16, 1, 0.3, 1);
          }
          @keyframes sentinelSlideIn {
            from {
              opacity: 0;
              transform: translateY(-10px) scale(0.98);
            }
            to {
              opacity: 1;
              transform: translateY(0) scale(1);
            }
          }
          .header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 12px;
            padding-bottom: 10px;
            border-bottom: 1px solid rgba(148, 163, 184, 0.16);
          }
          .brand {
            display: flex;
            align-items: center;
            gap: 8px;
          }
          .shield-box {
            width: 28px;
            height: 28px;
            border-radius: 8px;
            background: rgba(56, 225, 255, 0.12);
            border: 1px solid rgba(56, 225, 255, 0.35);
            display: flex;
            align-items: center;
            justify-content: center;
            color: #38e1ff;
            flex-shrink: 0;
          }
          .brand-text {
            display: flex;
            flex-direction: column;
          }
          .brand-title {
            font-size: 11px;
            font-weight: 800;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            color: #38e1ff;
          }
          .brand-sub {
            font-size: 10px;
            color: #94a3b8;
            margin-top: 1px;
          }
          .close-btn {
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid rgba(255, 255, 255, 0.1);
            color: #94a3b8;
            width: 24px;
            height: 24px;
            border-radius: 6px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: all 0.15s ease;
          }
          .close-btn:hover {
            background: rgba(255, 255, 255, 0.12);
            color: #ffffff;
          }
          .app-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 6px;
          }
          .app-title {
            font-size: 15px;
            font-weight: 700;
            color: #ffffff;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .protocol-pill {
            font-size: 10px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            padding: 2px 7px;
            border-radius: 999px;
            background: rgba(56, 225, 255, 0.12);
            color: #38e1ff;
            border: 1px solid rgba(56, 225, 255, 0.28);
            flex-shrink: 0;
          }
          .desc {
            font-size: 12px;
            line-height: 1.45;
            color: #cbd5e1;
            margin: 0 0 12px 0;
          }
          .identity-pill {
            background: rgba(24, 41, 61, 0.75);
            border: 1px solid rgba(100, 116, 139, 0.35);
            border-radius: 10px;
            padding: 8px 10px;
            margin-bottom: 12px;
            display: flex;
            align-items: center;
            gap: 8px;
          }
          .dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: ${l?"#34d399":"#fbbf24"};
            box-shadow: 0 0 8px ${l?"#34d399":"#fbbf24"};
            flex-shrink: 0;
          }
          .identity-info {
            min-width: 0;
            flex: 1;
          }
          .identity-label {
            font-size: 10px;
            color: #94a3b8;
            text-transform: uppercase;
            letter-spacing: 0.04em;
            font-weight: 600;
          }
          .identity-val {
            font-size: 12px;
            font-weight: 600;
            color: #f1f5f9;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            margin-top: 1px;
          }
          .auth-btn {
            width: 100%;
            padding: 10px 14px;
            border-radius: 10px;
            border: none;
            background: #38e1ff;
            color: #020617;
            font-size: 12.5px;
            font-weight: 700;
            letter-spacing: 0.02em;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            transition: all 0.15s ease;
            box-shadow: 0 0 18px rgba(56, 225, 255, 0.28);
          }
          .auth-btn:hover {
            background: #2bc4e0;
          }
          .auth-btn:disabled {
            opacity: 0.75;
            cursor: default;
          }
          .approved-box {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 10px;
            border-radius: 10px;
            background: rgba(16, 185, 129, 0.12);
            border: 1px solid rgba(52, 211, 153, 0.35);
          }
          .approved-icon {
            width: 32px;
            height: 32px;
            border-radius: 8px;
            background: rgba(16, 185, 129, 0.2);
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
          }
          .approved-title {
            font-size: 12.5px;
            font-weight: 700;
            color: #6ee7b7;
          }
          .approved-sub {
            font-size: 11px;
            color: #cbd5e1;
            margin-top: 2px;
          }
        </style>
        <div class="sentinel-card" role="dialog" aria-label="Sentinel Security Authentication">
          <div class="header">
            <div class="brand">
              <div class="shield-box">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                </svg>
              </div>
              <div class="brand-text">
                <span class="brand-title">Sentinel Security</span>
                <span class="brand-sub">Zero-Trust Identity Bridge</span>
              </div>
            </div>
            <button type="button" class="close-btn" id="sentinel-dismiss-btn" title="Dismiss">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>
          <div id="sentinel-prompt-body">
            <div class="app-row">
              <div class="app-title">${x(d)}</div>
              <span class="protocol-pill">${x(f)}</span>
            </div>
            <p class="desc">
              This site is tied to your Sentinel Security account. Authenticate via Sentinel Web Approval to sign in automatically.
            </p>
            <div class="identity-pill">
              <span class="dot"></span>
              <div class="identity-info">
                <div class="identity-label">Tied Account</div>
                <div class="identity-val">${x(b)}</div>
              </div>
            </div>
            <button type="button" class="auth-btn" id="sentinel-auth-btn">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
              </svg>
              <span id="sentinel-auth-btn-label">Authenticate with Sentinel</span>
            </button>
          </div>
        </div>
      `,c.getElementById("sentinel-dismiss-btn")?.addEventListener("click",()=>{a=window.location.pathname+window.location.search,g()});const u=c.getElementById("sentinel-auth-btn"),m=c.getElementById("sentinel-auth-btn-label");u?.addEventListener("click",()=>{u&&(u.disabled=!0),m&&(m.textContent="Waiting for Sentinel Approval...");try{h.runtime.sendMessage({type:"OPEN_SENTINEL_APPROVAL",service:t,currentUrl:window.location.href}).catch(()=>{u&&(u.disabled=!1),m&&(m.textContent="Authenticate with Sentinel")})}catch{u&&(u.disabled=!1),m&&(m.textContent="Authenticate with Sentinel")}}),(document.body||document.documentElement).appendChild(s)}function I(t,n,l){if(!n&&!t||i)return;i=!0,q(l);let e=0;const s=25,c=setInterval(()=>{e++;const{usernameInput:d,passwordInput:b}=C();if(b||d){if(d&&t&&A(d,t),b&&n&&A(b,n),b){clearInterval(c),o=Date.now();try{h.runtime.sendMessage({type:"AUTOFILL_COMPLETED"}).catch(()=>{})}catch{}setTimeout(()=>{g();const f=b.form||b.closest("form"),u=k(f,b);u?u.click():f&&typeof f.requestSubmit=="function"?f.requestSubmit():f&&typeof f.submit=="function"&&f.submit(),i=!1,t=null,n=null},350)}else if(d&&!b&&e>4){clearInterval(c);const f=d.form||d.closest("form"),u=document.querySelector("#identifierNext button, #identifierNext")||f?.querySelector('button[type="submit"], input[type="submit"]')||document.querySelector('button[type="submit"], input[type="submit"]')||k(f,d);if(u&&n){u.click();const m=n;n=null,t=null,setTimeout(()=>{i=!1,I(null,m,l)},1200)}else{i=!1,t=null,n=null;try{h.runtime.sendMessage({type:"AUTOFILL_COMPLETED"}).catch(()=>{})}catch{}}}}else if(e>=s){clearInterval(c),i=!1,t=null,n=null;try{h.runtime.sendMessage({type:"AUTOFILL_COMPLETED"}).catch(()=>{})}catch{}}},300)}function z(){const t=window.location.search;return t.includes("ssoToken=")||t.includes("ssoUserId=")}function w(){if(window!==window.top||i||Date.now()-o<8e3)return;const t=window.location.pathname+window.location.search;if(a===t)return;if(z()){g();return}const{usernameInput:n,passwordInput:l}=C();if(!(l||n)){r&&g();return}try{h.runtime.sendMessage({type:"CHECK_SITE_INTEGRATION",url:window.location.href,hasPasswordInput:!!l}).then(e=>{if(!e||!e.matched||!e.service){r&&g();return}U(e.service,e.user,!!e.isLoggedIn)}).catch(()=>{})}catch{}}try{h.runtime.onMessage.addListener(t=>{t&&t.type==="INJECT_CREDENTIALS"&&(t.password||t.username)&&I(t.username,t.password,t.appName)})}catch{}if(window===window.top){try{h.runtime.sendMessage({type:"REQUEST_PENDING_CREDENTIALS"}).then(e=>{e&&e.hasCredentials&&(e.password||e.username)?I(e.username,e.password,e.appName):w()}).catch(()=>{w()})}catch{w()}let t=null;const n=()=>{t&&clearTimeout(t),t=setTimeout(w,500)},l=new MutationObserver(()=>{document.visibilityState==="visible"&&n()});document.body&&l.observe(document.body,{childList:!0,subtree:!0}),window.addEventListener("popstate",n),window.addEventListener("hashchange",n)}}},_={debug:(...i)=>([...i],void 0),log:(...i)=>([...i],void 0),warn:(...i)=>([...i],void 0),error:(...i)=>([...i],void 0)},T=class L extends Event{static EVENT_NAME=S("wxt:locationchange");constructor(o,a){super(L.EVENT_NAME,{}),this.newUrl=o,this.oldUrl=a}};function S(i){return`${h?.runtime?.id}:autofill-target:${i}`}var M=typeof globalThis.navigation?.addEventListener=="function";function O(i){let o,a=!1;return{run(){a||(a=!0,o=new URL(location.href),M?globalThis.navigation.addEventListener("navigate",r=>{const p=new URL(r.destination.url);p.href!==o.href&&(window.dispatchEvent(new T(p,o)),o=p)},{signal:i.signal}):i.setInterval(()=>{const r=new URL(location.href);r.href!==o.href&&(window.dispatchEvent(new T(r,o)),o=r)},1e3))}}}var B=class v{static SCRIPT_STARTED_MESSAGE_TYPE=S("wxt:content-script-started");id;abortController;locationWatcher=O(this);constructor(o,a){this.contentScriptName=o,this.options=a,this.id=Math.random().toString(36).slice(2),this.abortController=new AbortController,this.stopOldScripts(),this.listenForNewerScripts()}get signal(){return this.abortController.signal}abort(o){return this.abortController.abort(o)}get isInvalid(){return h.runtime?.id==null&&this.notifyInvalidated(),this.signal.aborted}get isValid(){return!this.isInvalid}onInvalidated(o){return this.signal.addEventListener("abort",o),()=>this.signal.removeEventListener("abort",o)}block(){return new Promise(()=>{})}setInterval(o,a){const r=setInterval(()=>{this.isValid&&o()},a);return this.onInvalidated(()=>clearInterval(r)),r}setTimeout(o,a){const r=setTimeout(()=>{this.isValid&&o()},a);return this.onInvalidated(()=>clearTimeout(r)),r}requestAnimationFrame(o){const a=requestAnimationFrame((...r)=>{this.isValid&&o(...r)});return this.onInvalidated(()=>cancelAnimationFrame(a)),a}requestIdleCallback(o,a){const r=requestIdleCallback((...p)=>{this.signal.aborted||o(...p)},a);return this.onInvalidated(()=>cancelIdleCallback(r)),r}addEventListener(o,a,r,p){a==="wxt:locationchange"&&this.isValid&&this.locationWatcher.run(),o.addEventListener?.(a.startsWith("wxt:")?S(a):a,r,{...p,signal:this.signal})}notifyInvalidated(){this.abort("Content script context invalidated"),_.debug(`Content script "${this.contentScriptName}" context invalidated`)}stopOldScripts(){document.dispatchEvent(new CustomEvent(v.SCRIPT_STARTED_MESSAGE_TYPE,{detail:{contentScriptName:this.contentScriptName,messageId:this.id}})),this.options?.noScriptStartedPostMessage||window.postMessage({type:v.SCRIPT_STARTED_MESSAGE_TYPE,contentScriptName:this.contentScriptName,messageId:this.id},"*")}verifyScriptStartedEvent(o){const a=o.detail?.contentScriptName===this.contentScriptName,r=o.detail?.messageId===this.id;return a&&!r}listenForNewerScripts(){const o=a=>{!(a instanceof CustomEvent)||!this.verifyScriptStartedEvent(a)||this.notifyInvalidated()};document.addEventListener(v.SCRIPT_STARTED_MESSAGE_TYPE,o),this.onInvalidated(()=>document.removeEventListener(v.SCRIPT_STARTED_MESSAGE_TYPE,o))}};function V(){}var R={debug:(...i)=>([...i],void 0),log:(...i)=>([...i],void 0),warn:(...i)=>([...i],void 0),error:(...i)=>([...i],void 0)},D=(async()=>{try{const{main:i,...o}=P;return await i(new B("autofill-target",o))}catch(i){throw R.error('The content script "autofill-target" crashed on startup!',i),i}})();return D})();
