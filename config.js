// Configuração pública compartilhada pelo site e pelo painel do Futeboleiros OFC.
// Use somente a URL e a chave pública (Publishable Key ou anon key) do projeto.
// Nunca coloque a service_role ou qualquer chave secreta neste arquivo.
window.MAISHORAS_CONFIG = {
  SUPABASE_URL: "https://ahukdnwpvkzzqffjrjla.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_J3rDs4iS9qh7BzWYbRApNw_5nZ_ybM6",
  DUPLICATE_PROTECTION_ENABLED: true
};

// Alias mantido separado para permitir a migração sem pedir novamente as credenciais.
window.FUTEBOLEROS_CONFIG = window.MAISHORAS_CONFIG;
