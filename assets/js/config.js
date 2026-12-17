// Only the public project identifier and the publishable key belong on Pages.
window.zangetsCloud = new Promise((resolve) => {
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
        { auth: { flowType: "pkce", detectSessionInUrl: true } }
      ));
    } catch {
      resolve(null);
    }
  };
  document.head.appendChild(script);
});
