-- CreateTable
CREATE TABLE "pet_health" (
    "id" UUID NOT NULL,
    "pet_id" TEXT NOT NULL,
    "tracker_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "activity_data_synced_at" TIMESTAMP(3) NOT NULL,
    "active_minutes" INTEGER NOT NULL,
    "active_minutes_goal" INTEGER NOT NULL,
    "hourly_active_minutes" INTEGER[],
    "hourly_very_active_minutes" INTEGER[],
    "day_sleep_minutes" INTEGER NOT NULL,
    "night_sleep_minutes" INTEGER NOT NULL,
    "calm_minutes" INTEGER NOT NULL,
    "bark_status" TEXT NOT NULL,
    "resting_heart_rate_status" TEXT NOT NULL,
    "resting_respiratory_rate_status" TEXT NOT NULL,
    "scratch_status" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pet_health_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pet_health_state_segments" (
    "id" UUID NOT NULL,
    "pet_health_id" UUID NOT NULL,
    "start_offset_seconds" INTEGER NOT NULL,
    "duration_seconds" INTEGER NOT NULL,
    "state" TEXT NOT NULL,

    CONSTRAINT "pet_health_state_segments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pet_health_pet_id_tracker_id_date_key" ON "pet_health"("pet_id", "tracker_id", "date");

-- CreateIndex
CREATE INDEX "pet_health_state_segments_pet_health_id_start_offset_second_idx" ON "pet_health_state_segments"("pet_health_id", "start_offset_seconds");

-- AddForeignKey
ALTER TABLE "pet_health_state_segments" ADD CONSTRAINT "pet_health_state_segments_pet_health_id_fkey" FOREIGN KEY ("pet_health_id") REFERENCES "pet_health"("id") ON DELETE CASCADE ON UPDATE CASCADE;

