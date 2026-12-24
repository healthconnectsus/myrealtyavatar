package com.myrealtyavatar.app

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.edit
import kotlin.concurrent.thread
import kotlin.math.abs

/** What a new mortgage rate means for one home, in a title and a sentence. Null when the payment hardly moves. */
fun rateNews(home: Home, before: Double, now: Double): Pair<String, String>? {
    val gap = payment(home.price * 0.8, now) - payment(home.price * 0.8, before)
    if (abs(now - before) < 0.005 || abs(gap) < 1) return null
    val title = "Mortgage rates ${if (now < before) "fell" else "rose"} to ${rateText(now)}"
    val change = "${money(abs(gap))} ${if (gap < 0) "less" else "more"} a month"
    return title to if (home.mode == Mode.buyer) "For ${home.address} that’s $change than at ${rateText(before)}: now ${money(payment(home.price * 0.8, now))}, with 20% down."
    else "Someone buying ${home.address} would pay $change than at ${rateText(before)}. That changes what buyers can offer."
}

/** Looks at the weekly rate twice a day, and says so when it has moved. Only runs when somebody turned it on. */
class RateWatch : JobService() {
    override fun onStartJob(params: JobParameters): Boolean {
        thread { runCatching { check(applicationContext) }; jobFinished(params, false) }
        return true
    }
    override fun onStopJob(params: JobParameters) = true

    companion object {
        private const val JOB = 7
        private const val CHANNEL = "rates"
        private fun store(context: Context) = context.getSharedPreferences("rate-watch", Context.MODE_PRIVATE)

        fun set(context: Context, on: Boolean) {
            val jobs = context.getSystemService(JobScheduler::class.java)
            if (!on) { jobs.cancel(JOB); return }
            store(context).edit { putFloat("seen", context.desk.market.rate.toFloat()) }
            jobs.schedule(JobInfo.Builder(JOB, ComponentName(context, RateWatch::class.java)).setPeriodic(12 * 3600_000L).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build())
        }

        /** Fetches the rate and tells the person if it differs from the last one they were told about. Returns what was said. */
        fun check(context: Context): Pair<String, String>? {
            val desk = context.desk
            val now = desk.fetch(areaFor(desk.home.city))?.rate ?: return null
            val seen = store(context).getFloat("seen", now.toFloat()).toDouble()
            val news = rateNews(desk.home, seen, now) ?: return null
            store(context).edit { putFloat("seen", now.toFloat()) }
            RateWidget.update(context)
            tell(context, news)
            return news
        }

        private fun tell(context: Context, news: Pair<String, String>) {
            if (Build.VERSION.SDK_INT >= 33 && !context.allowed(Manifest.permission.POST_NOTIFICATIONS)) return
            val manager = context.getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(NotificationChannel(CHANNEL, "Mortgage rates", NotificationManager.IMPORTANCE_DEFAULT).apply { description = "When the weekly average moves, and what it means for your home" })
            val open = PendingIntent.getActivity(context, 2, Intent(context, MainActivity::class.java).setAction("com.myrealtyavatar.app.RATES"), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            manager.notify(1, NotificationCompat.Builder(context, CHANNEL).setSmallIcon(R.drawable.note_rate).setColor(0xFFD9096F.toInt()).setContentTitle(news.first).setContentText(news.second)
                .setStyle(NotificationCompat.BigTextStyle().bigText(news.second + " Freddie Mac weekly average, before tax and insurance.")).setContentIntent(open).setAutoCancel(true).build())
        }
    }
}
