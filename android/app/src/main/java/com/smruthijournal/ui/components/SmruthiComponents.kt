package com.smruthijournal.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.smruthijournal.R
import com.smruthijournal.journal.ArtworkStyle
import com.smruthijournal.journal.MediaType
import com.smruthijournal.ui.theme.LocalSmruthiColors

/** Elevated white card matching nidhi-wealth's NidhiCard style. */
@Composable
internal fun SmruthiCard(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    contentPadding: PaddingValues = PaddingValues(16.dp),
    content: @Composable ColumnScope.() -> Unit,
) {
    val colors = LocalSmruthiColors.current
    val shape = RoundedCornerShape(18.dp)
    Surface(
        modifier = modifier
            .fillMaxWidth()
            .then(if (onClick != null) Modifier.clip(shape).clickable(onClick = onClick) else Modifier),
        shape = shape,
        color = colors.cardSurface,
        shadowElevation = 2.dp,
        border = BorderStroke(1.dp, colors.subtleBorder),
    ) {
        Column(
            modifier = Modifier.padding(contentPadding),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            content = content,
        )
    }
}

/** Deterministic offline-ready artwork thumbnail for sample photos, book covers, audio, video & PDFs. */
@Composable
internal fun SmruthiMediaArtwork(
    style: ArtworkStyle,
    mediaType: MediaType,
    label: String,
    modifier: Modifier = Modifier,
    compact: Boolean = false,
) {
    val (startColor, endColor, accent) = when (style) {
        ArtworkStyle.SPA_SUNSET -> Triple(Color(0xFF1D4E89), Color(0xFF00B2CA), Color(0xFFFBD1A2))
        ArtworkStyle.BOOK_INDIGO -> Triple(Color(0xFF3949AB), Color(0xFF1E296B), Color(0xFFC5CAE9))
        ArtworkStyle.BOOK_AMBER -> Triple(Color(0xFFF59E0B), Color(0xFFD97706), Color(0xFFFEF3C7))
        ArtworkStyle.BOOK_AQUA -> Triple(Color(0xFF0E7490), Color(0xFF22D3EE), Color(0xFFCFFAFE))
        ArtworkStyle.BOOK_ROSE -> Triple(Color(0xFFBE185D), Color(0xFFFB7185), Color(0xFFFFE4E6))
        ArtworkStyle.BOOK_EMERALD -> Triple(Color(0xFF047857), Color(0xFF34D399), Color(0xFFD1FAE5))
        ArtworkStyle.MOUNTAIN_MIST -> Triple(Color(0xFF334155), Color(0xFF64748B), Color(0xFFBAE6FD))
        ArtworkStyle.FOREST_TRAIL -> Triple(Color(0xFF166534), Color(0xFF4ADE80), Color(0xFFDCFCE7))
        ArtworkStyle.VOICE_WAVE -> Triple(Color(0xFF4B5EC0), Color(0xFF7B8EF5), Color(0xFFE3E8FF))
        ArtworkStyle.DOC_SLATE -> Triple(Color(0xFF334155), Color(0xFF475569), Color(0xFFE2E8F0))
    }

    Box(
        modifier = modifier.background(
            Brush.linearGradient(colors = listOf(startColor, endColor)),
        ),
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            drawCircle(
                color = accent.copy(alpha = 0.22f),
                radius = size.minDimension * 0.45f,
                center = Offset(size.width * 0.82f, size.height * 0.22f),
            )
            drawCircle(
                color = Color.White.copy(alpha = 0.12f),
                radius = size.minDimension * 0.34f,
                center = Offset(size.width * 0.18f, size.height * 0.85f),
            )
            if (mediaType == MediaType.AUDIO) {
                val barCount = 7
                val step = size.width / (barCount + 2)
                val heights = listOf(0.28f, 0.55f, 0.42f, 0.72f, 0.50f, 0.64f, 0.32f)
                heights.forEachIndexed { idx, h ->
                    val x = step * (idx + 1.5f)
                    val barH = size.height * h * 0.55f
                    drawLine(
                        color = Color.White.copy(alpha = 0.78f),
                        start = Offset(x, size.height * 0.5f - barH / 2f),
                        end = Offset(x, size.height * 0.5f + barH / 2f),
                        strokeWidth = (size.width * 0.045f).coerceAtLeast(3f),
                    )
                }
            }
        }

        if (!compact && label.isNotBlank()) {
            Text(
                text = label,
                color = Color.White.copy(alpha = 0.94f),
                fontSize = 11.sp,
                lineHeight = 14.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .padding(8.dp),
            )
        }

        if (mediaType != MediaType.PHOTO) {
            val badgeIcon = when (mediaType) {
                MediaType.AUDIO -> R.drawable.ic_mic
                MediaType.VIDEO -> R.drawable.ic_play
                MediaType.PDF -> R.drawable.ic_doc
                MediaType.PHOTO -> R.drawable.ic_book
            }
            Box(
                modifier = Modifier
                    .align(if (compact) Alignment.Center else Alignment.TopEnd)
                    .padding(6.dp)
                    .size(if (compact) 24.dp else 26.dp)
                    .clip(CircleShape)
                    .background(Color.Black.copy(alpha = 0.42f)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    painter = painterResource(badgeIcon),
                    contentDescription = mediaType.label,
                    tint = Color.White,
                    modifier = Modifier.size(14.dp),
                )
            }
        }
    }
}

/** Circular indigo FAB matching the reference screens and nidhi-wealth accent. */
@Composable
internal fun SmruthiFab(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    containerColor: Color = MaterialTheme.colorScheme.primary,
) {
    Surface(
        modifier = modifier
            .size(56.dp)
            .clip(CircleShape)
            .clickable(onClick = onClick),
        shape = CircleShape,
        color = containerColor,
        shadowElevation = 6.dp,
    ) {
        Box(contentAlignment = Alignment.Center) {
            Icon(
                painter = painterResource(R.drawable.ic_plus),
                contentDescription = "New journal entry",
                tint = Color.White,
                modifier = Modifier.size(26.dp),
            )
        }
    }
}
