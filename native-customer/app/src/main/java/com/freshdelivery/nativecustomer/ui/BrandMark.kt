package com.freshdelivery.nativecustomer.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.freshdelivery.nativecustomer.R

/** Fresh2GO logo A (bag + GO arrow + leaf), same as the launcher icon, website and iPhone app. */
@Composable
fun Fresh2GoBagMark(
    modifier: Modifier = Modifier,
    size: Dp = 72.dp,
) {
    Image(
        painter = painterResource(R.drawable.ic_brand_mark),
        contentDescription = "Fresh2GO",
        modifier = modifier.then(Modifier.size(size)),
    )
}
