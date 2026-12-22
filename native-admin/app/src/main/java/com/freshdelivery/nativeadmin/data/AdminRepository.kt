package com.freshdelivery.nativeadmin.data

import io.github.jan.supabase.auth.auth
import io.github.jan.supabase.auth.providers.builtin.Email
import io.github.jan.supabase.postgrest.from
import io.github.jan.supabase.postgrest.postgrest
import io.github.jan.supabase.postgrest.query.Order
import io.github.jan.supabase.postgrest.rpc
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

class AdminRepository {
    private val sb get() = SupabaseModule.client

    suspend fun signIn(email: String, password: String) {
        sb.auth.signInWith(Email) {
            this.email = email.trim()
            this.password = password
        }
    }

    suspend fun signOut() {
        runCatching { sb.auth.signOut() }
    }

    suspend fun currentUserId(): String? =
        sb.auth.currentSessionOrNull()?.user?.id

    @Serializable
    private data class RoleRow(
        val user_id: String? = null,
        val role: String? = null,
    )

    suspend fun isAdmin(userId: String): Boolean {
        return try {
            val rows = sb.from("user_roles").select {
                filter { eq("user_id", userId) }
            }.decodeList<RoleRow>()
            if (rows.any { it.role == "admin" }) return true
            val p = sb.from("profiles").select {
                filter { eq("user_id", userId) }
            }.decodeList<ProfileRow>()
            p.firstOrNull()?.role == "admin"
        } catch (_: Throwable) {
            false
        }
    }

    suspend fun loadDrivers(): List<DriverUi> {
        // Errors are not swallowed: a failed load must show an error, not "0 drivers".
        val states = sb.from("driver_state").select().decodeList<DriverStateRow>()
        val profiles = sb.from("driver_profiles").select().decodeList<DriverProfileRow>()
        val ids = (profiles.map { it.user_id } + states.map { it.driver_id }).distinct()
        val names = if (ids.isEmpty()) emptyMap() else sb.from("profiles").select {
            filter { isIn("user_id", ids) }
        }.decodeList<ProfileRow>().associateBy { it.user_id }

        val byId = profiles.associateBy { it.user_id }
        val stateBy = states.associateBy { it.driver_id }
        return ids.map { id ->
            val st = stateBy[id]
            val dp = byId[id]
            val prof = names[id]
            DriverUi(
                id = id,
                name = prof?.full_name?.ifBlank { null } ?: id.take(8),
                phone = prof?.phone,
                online = st?.shift_started_at != null,
                onBreak = st?.on_break == true,
                active = dp?.is_active != false,
                callRole = dp?.call_role ?: "standard",
                vehicle = dp?.vehicle_type,
                lat = st?.last_lat,
                lng = st?.last_lng,
                updatedAt = st?.updated_at,
            )
        }.sortedWith(
            compareByDescending<DriverUi> { it.online }
                .thenByDescending { it.active }
                .thenBy { it.name },
        )
    }

    /** Orders that still need attention, filtered on the server (delivered / cancelled excluded). */
    suspend fun loadOpenOrders(): List<OrderRow> =
        sb.from("orders").select {
            filter { isIn("status", OPEN_ORDER_STATUSES) }
            order("created_at", Order.DESCENDING)
            limit(120)
        }.decodeList<OrderRow>()

    suspend fun loadStores(): List<StoreRow> =
        sb.from("stores").select().decodeList<StoreRow>().sortedBy { it.name }

    suspend fun loadStoreCalls(): List<StoreCallRow> =
        sb.from("store_driver_calls").select {
            filter { isIn("status", listOf("open", "accepted")) }
            order("created_at", Order.DESCENDING)
            limit(50)
        }.decodeList<StoreCallRow>()

    fun snapshot(
        drivers: List<DriverUi>,
        orders: List<OrderRow>,
        stores: List<StoreRow>,
        calls: List<StoreCallRow>,
    ): OpsSnapshot {
        return OpsSnapshot(
            openOrders = orders.count { it.status in KITCHEN_STATUSES },
            onlineDrivers = drivers.count { it.online && !it.onBreak },
            onBreakDrivers = drivers.count { it.online && it.onBreak },
            activeStores = stores.count { it.is_active == true },
            onRoadOrders = orders.count { it.status in ROAD_STATUSES },
            openStoreCalls = calls.count { it.status == "open" },
            acceptedStoreCalls = calls.count { it.status == "accepted" },
        )
    }

    suspend fun setDriverActive(driverId: String, active: Boolean) {
        sb.postgrest.rpc(
            "admin_set_driver_active",
            buildJsonObject {
                // The database function's parameter is p_user_id (p_driver_id made every call fail).
                put("p_user_id", driverId)
                put("p_active", active)
            },
        )
    }

    suspend fun forceOrderStatus(orderId: String, status: String) {
        sb.postgrest.rpc(
            "admin_force_order_status",
            buildJsonObject {
                put("p_order_id", orderId)
                put("p_status", status)
            },
        )
    }

    suspend fun assignOrderDriver(orderId: String, driverId: String) {
        sb.postgrest.rpc(
            "admin_assign_order_driver",
            buildJsonObject {
                put("p_order_id", orderId)
                put("p_driver_id", driverId)
            },
        )
    }
}
