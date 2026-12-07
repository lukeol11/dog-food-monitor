-- CreateTable
CREATE TABLE "weather_readings" (
    "id" UUID NOT NULL,
    "tracker_id" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "location_time" TIMESTAMP(3) NOT NULL,
    "observed_at" TIMESTAMP(3) NOT NULL,
    "condition" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "temperature_c" DOUBLE PRECISION NOT NULL,
    "feels_like_c" DOUBLE PRECISION NOT NULL,
    "humidity_percent" INTEGER NOT NULL,
    "wind_speed_mps" DOUBLE PRECISION NOT NULL,
    "wind_gust_mps" DOUBLE PRECISION,
    "wind_direction_deg" INTEGER NOT NULL,
    "cloud_cover_percent" INTEGER NOT NULL,
    "rain_mm_last_hour" DOUBLE PRECISION NOT NULL,
    "snow_mm_last_hour" DOUBLE PRECISION NOT NULL,
    "sunrise" TIMESTAMP(3) NOT NULL,
    "sunset" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "weather_readings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "weather_readings_tracker_id_observed_at_idx" ON "weather_readings"("tracker_id", "observed_at");
