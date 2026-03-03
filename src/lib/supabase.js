/**
 * Supabase Client
 * Singleton connection to Supabase for tenant registry and data persistence
 */

const { createClient } = require("@supabase/supabase-js");

let client = null;

function getSupabase() {
  if (!client) {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseKey) {
      throw new Error(
        "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables",
      );
    }
    client = createClient(supabaseUrl, supabaseKey);
  }
  return client;
}

module.exports = { getSupabase };
