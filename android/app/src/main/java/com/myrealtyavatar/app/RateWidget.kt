package com.myrealtyavatar.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

/** This week's mortgage rate, and what it means for the person's home, on the phone's home screen. */
class RateWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) { update(context); context.desk.refresh() }

    companion object {
        fun update(context: Context) {
            val manager = AppWidgetManager.getInstance(context) ?: return
            val ids = manager.getAppWidgetIds(ComponentName(context, RateWidget::class.java))
            if (ids.isEmpty()) return
            val desk = context.desk
            val rate = desk.market.rate
            val week = desk.market.rates.takeLast(2).let { if (it.size == 2) it[1].value - it[0].value else 0.0 }
            val view = RemoteViews(context.packageName, R.layout.rate_widget).apply {
                setTextViewText(R.id.rate, rateText(rate))
                setTextViewText(R.id.move, if (kotlin.math.abs(week) < 0.005) "Same as last week" else "%s %.2f this week".format(java.util.Locale.US, if (week > 0) "Up" else "Down", kotlin.math.abs(week)))
                setTextViewText(R.id.pay, "${money(payment(desk.home.price * 0.8, rate))} a month")
                setTextViewText(R.id.home, desk.home.address)
                setOnClickPendingIntent(R.id.all, PendingIntent.getActivity(context, 1, Intent(context, MainActivity::class.java).setAction("com.myrealtyavatar.app.RATES"), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            }
            manager.updateAppWidget(ids, view)
        }
    }
}
