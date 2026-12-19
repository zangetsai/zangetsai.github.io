// Only the public project identifier and the publishable key belong on Pages.
window.zangetsCloud = new Promise((resolve) => {
  const admin = document.currentScript.hasAttribute("data-admin");
  const callbackType = new URLSearchParams(location.hash.slice(1)).get("type");
  const passwordLink = callbackType === "invite" || callbackType === "recovery";
  if (admin) window.zangetsPasswordLink = passwordLink;
  // Supabase Dashboard invitations return to the Site URL using the implicit flow.
  // Keep the fragment on this origin and out of the regular site's persistent session.
  if (passwordLink && !admin) {
    location.replace("/admin.html" + location.hash);
    resolve(null);
    return;
  }
  const auth = admin ? {
    storageKey: "zangetsai-admin",
    persistSession: false,
    autoRefreshToken: false,
    flowType: "implicit",
    detectSessionInUrl: passwordLink,
  } : { flowType: "pkce", detectSessionInUrl: true };
  const script = document.createElement("script");
  script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/dist/umd/supabase.js";
  script.integrity = "sha384-FwcSWLQVADltHPNUvAcFYVAWQOxfo21+ooyn1d4/w2k41CctUzs4Fn9o3nO11RE7";
  script.crossOrigin = "anonymous";
  script.onerror = () => resolve(null);
  script.onload = () => {
    try {
      resolve(window.supabase.createClient(
        "https://cgdbyjvshufbjjesrgph.supabase.co",
        "sb_publishable_6UANufhL_sHnKtyX_pQ7Qw_eqLDockI",
        { auth }
      ));
    } catch {
      resolve(null);
    }
  };
  document.head.appendChild(script);
});
