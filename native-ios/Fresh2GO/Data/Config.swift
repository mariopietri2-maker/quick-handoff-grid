import Foundation
import Supabase

/// Same backend as the Android app and fresh2go.gr. The anon key is public by design
/// (row-level security protects the data).
enum AppConfig {
    static let supabaseURL = URL(string: "https://ojkesspghyqmjmupybva.supabase.co")!
    static let supabaseAnonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9qa2Vzc3BnaHlxbWptdXB5YnZhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ1MzgwMzMsImV4cCI6MjEwMDExNDAzM30.aynpavzUkC4ZJqKp5lBvDMtFE1xoyAABe0kXjNaDCWk"
}

let supabase = SupabaseClient(supabaseURL: AppConfig.supabaseURL, supabaseKey: AppConfig.supabaseAnonKey)
