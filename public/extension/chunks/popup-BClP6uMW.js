(function(){const o=document.createElement("link").relList;if(o&&o.supports&&o.supports("modulepreload"))return;for(const t of document.querySelectorAll('link[rel="modulepreload"]'))s(t);new MutationObserver(t=>{for(const e of t)if(e.type==="childList")for(const n of e.addedNodes)n.tagName==="LINK"&&n.rel==="modulepreload"&&s(n)}).observe(document,{childList:!0,subtree:!0});function a(t){const e={};return t.integrity&&(e.integrity=t.integrity),t.referrerPolicy&&(e.referrerPolicy=t.referrerPolicy),t.crossOrigin==="use-credentials"?e.credentials="include":t.crossOrigin==="anonymous"?e.credentials="omit":e.credentials="same-origin",e}function s(t){if(t.ep)return;t.ep=!0;const e=a(t);fetch(t.href,e)}})();var g=globalThis.browser?.runtime?.id?globalThis.browser:globalThis.chrome,c=g,l="https://web-beta-orcin-33.vercel.app";document.addEventListener("DOMContentLoaded",()=>{const i=document.getElementById("content");if(!i)return;try{c.runtime.sendMessage({type:"GET_SENTINEL_STATUS"}).then(e=>{const n=e?.portalOrigin||l;e&&e.isLoggedIn&&e.user?s(e.user,n,e.servicesCount||0):c.storage.local.get("sentinelSession").then(d=>{const r=d?.sentinelSession;r&&r.isLoggedIn&&r.user?s(r.user,r.portalOrigin||n,Array.isArray(r.services)?r.services.length:0):t(n)}).catch(()=>t(n))}).catch(()=>{t(l)})}catch{t(l)}function o(e){return e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function a(e){try{const n=new URL(e);if(n.protocol==="https:"||n.protocol==="http:")return n.origin}catch{}return l}function s(e,n,d){if(!i)return;const r=a(n),p=o(String(e.email||e.username||"Authenticated User")),u=Number(d)||0;i.innerHTML=`
      <div class="status-card">
        <div class="status-badge" style="color: #34d399;">
          <span class="dot online"></span>
          <span>Sentinel Connected (${u} Linked ${u===1?"App":"Apps"})</span>
        </div>
        <div class="user-info">${p}</div>
        <div class="desc" style="margin-top: 6px;">
          In-site authentication popup and autofill bridge are active. Open any linked website or launch from Sentinel Web Portal to authenticate and sign in automatically.
        </div>
      </div>
      <button id="openDashboardBtn" class="btn btn-primary">Open Sentinel Launchpad</button>
    `,document.getElementById("openDashboardBtn")?.addEventListener("click",()=>{c.tabs.create({url:`${r}/dashboard`})})}function t(e){if(!i)return;const n=a(e);i.innerHTML=`
      <div class="status-card">
        <div class="status-badge" style="color: #f87171;">
          <span class="dot offline"></span>
          <span>Authentication Required</span>
        </div>
        <div class="desc">
          You are not signed in to Sentinel Security. Please log in to your web portal account to enable in-site authentication and credential autofill.
        </div>
      </div>
      <button id="loginBtn" class="btn btn-primary">Sign In to Sentinel</button>
    `,document.getElementById("loginBtn")?.addEventListener("click",()=>{c.tabs.create({url:`${n}/login`})})}});
