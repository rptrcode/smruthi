package com.smruthijournal.records

internal enum class RecordType(
    val apiValue: String,
    val label: String,
    val singular: String,
    val defaultStatus: String,
    val statuses: List<String>,
    val subtitleHint: String,
    val locationHint: String,
    val primaryDateHint: String,
    val expiryDateHint: String,
) {
    ITEM(
        apiValue = "item",
        label = "Items",
        singular = "Item",
        defaultStatus = "owned",
        statuses = listOf("owned", "lent", "wishlist", "sold"),
        subtitleHint = "Brand / Model",
        locationHint = "Where it's kept",
        primaryDateHint = "Acquired (YYYY-MM-DD)",
        expiryDateHint = "Warranty expiry (YYYY-MM-DD)",
    ),
    DOCUMENT(
        apiValue = "document",
        label = "Documents",
        singular = "Document",
        defaultStatus = "active",
        statuses = listOf("active", "expiring", "expired", "archived"),
        subtitleHint = "Doc number / Issuer",
        locationHint = "Folder / Storage location",
        primaryDateHint = "Issue date (YYYY-MM-DD)",
        expiryDateHint = "Expiry / renewal (YYYY-MM-DD)",
    ),
    MAINTENANCE(
        apiValue = "maintenance",
        label = "Maintenance",
        singular = "Maintenance",
        defaultStatus = "completed",
        statuses = listOf("completed", "scheduled", "due"),
        subtitleHint = "Vehicle / Appliance",
        locationHint = "Service center / Contact",
        primaryDateHint = "Service date (YYYY-MM-DD)",
        expiryDateHint = "Next service due (YYYY-MM-DD)",
    ),
    HEALTH(
        apiValue = "health",
        label = "Health",
        singular = "Health",
        defaultStatus = "active",
        statuses = listOf("active", "resolved", "routine"),
        subtitleHint = "Doctor / Clinic / Lab",
        locationHint = "Hospital / City",
        primaryDateHint = "Visit / Test date (YYYY-MM-DD)",
        expiryDateHint = "Next checkup (YYYY-MM-DD)",
    ),
    PERSON(
        apiValue = "person",
        label = "People",
        singular = "Person",
        defaultStatus = "family",
        statuses = listOf("family", "friend", "colleague", "contact"),
        subtitleHint = "Relationship / Role",
        locationHint = "City / Address",
        primaryDateHint = "Birthday (YYYY-MM-DD)",
        expiryDateHint = "Next occasion (YYYY-MM-DD)",
    ),
    PLACE(
        apiValue = "place",
        label = "Places",
        singular = "Place",
        defaultStatus = "visited",
        statuses = listOf("visited", "wishlist", "favorite"),
        subtitleHint = "Category (Cafe, Hike, Stay)",
        locationHint = "Area / City",
        primaryDateHint = "Visited date (YYYY-MM-DD)",
        expiryDateHint = "Revisit target (YYYY-MM-DD)",
    );

    companion object {
        fun fromApi(raw: String): RecordType =
            entries.firstOrNull { it.apiValue == raw } ?: ITEM
    }
}

internal data class RecordItem(
    val id: String,
    val recordType: RecordType,
    val title: String,
    val subtitle: String = "",
    val status: String = recordType.defaultStatus,
    val locationOrStorage: String = "",
    val primaryDate: String? = null,
    val expiryOrNextDate: String? = null,
    val rating: Int? = null,
    val notes: String = "",
    val tags: List<String> = emptyList(),
    val attributes: Map<String, String> = emptyMap(),
)
