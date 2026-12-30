package com.myrealtyavatar.app

import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.asin
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.tan

/** Where the sun stands, in degrees: azimuth clockwise from true north, altitude above the horizon. */
data class SunAt(val minute: Int, val azimuth: Double, val altitude: Double) : Plain()

object Sun {
    private const val R = PI / 180

    /** Good to a small fraction of a degree, which is far better than a phone's compass (NOAA's solar equations). */
    fun position(time: ZonedDateTime, lat: Double, lon: Double): Pair<Double, Double> {
        val days = time.toEpochSecond() / 86400.0 + 2440587.5 - 2451545.0
        val c = days / 36525
        val l = (280.46646 + c * (36000.76983 + c * 0.0003032)).mod(360.0)
        val m = (357.52911 + c * (35999.05029 - 0.0001537 * c)) * R
        val center = sin(m) * (1.914602 - c * (0.004817 + 0.000014 * c)) + sin(2 * m) * (0.019993 - 0.000101 * c) + sin(3 * m) * 0.000289
        val omega = (125.04 - 1934.136 * c) * R
        val lambda = (l + center - 0.00569 - 0.00478 * sin(omega)) * R
        val tilt = (23.439291 - 0.0130042 * c + 0.00256 * cos(omega)) * R
        val right = atan2(cos(tilt) * sin(lambda), cos(lambda))
        val decl = asin(sin(tilt) * sin(lambda))
        val sidereal = (280.46061837 + 360.98564736629 * days).mod(360.0)
        val hour = (sidereal + lon) * R - right
        val phi = lat * R
        val altitude = asin(sin(phi) * sin(decl) + cos(phi) * cos(decl) * cos(hour))
        val azimuth = atan2(sin(hour), cos(hour) * sin(phi) - tan(decl) * cos(phi)) + PI
        return (azimuth / R).mod(360.0) to altitude / R
    }

    /** The whole day in steps, by the clock on the wall there. */
    fun day(date: LocalDate, lat: Double, lon: Double, zone: ZoneId, step: Int = 10): List<SunAt> {
        val start = date.atStartOfDay(zone)
        return (0 until 1440 step step).map { minute ->
            // Wall-clock time, so the day the clocks change still reads right.
            val (azimuth, altitude) = position(start.toLocalDateTime().plusMinutes(minute.toLong()).atZone(zone), lat, lon)
            SunAt(minute, azimuth, altitude)
        }
    }

    private fun apart(a: Double, b: Double) = abs((a - b + 540).mod(360.0) - 180)

    /** When direct sun can come through a window that looks out toward [facing]: the sun is up and not too far to the side. */
    fun through(day: List<SunAt>, facing: Double): List<IntRange> {
        val hits = day.filter { it.altitude > 3 && apart(it.azimuth, facing) < 75 }.map { it.minute }
        if (hits.isEmpty()) return emptyList()
        val step = day[1].minute - day[0].minute
        val ranges = mutableListOf<IntRange>()
        var from = hits[0]
        hits.zipWithNext { a, b -> if (b - a > step) { ranges += from..a; from = b } }
        ranges += from..hits.last()
        return ranges.filter { it.last - it.first >= 20 }
    }

    /** The longest day of the year there, and the shortest. */
    fun solstices(year: Int, lat: Double): Pair<LocalDate, LocalDate> {
        val june = LocalDate.of(year, 6, 21)
        val december = LocalDate.of(year, 12, 21)
        return if (lat >= 0) june to december else december to june
    }

    fun name(azimuth: Double) = listOf("north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest")[((azimuth + 22.5).mod(360.0) / 45).toInt()]
    fun clock(minute: Int): String {
        val hour = minute / 60 % 24
        return "${if (hour % 12 == 0) 12 else hour % 12}:${"%02d".format(minute % 60)} ${if (hour < 12) "AM" else "PM"}"
    }
}
