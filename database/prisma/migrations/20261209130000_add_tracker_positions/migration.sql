-- CreateTable
CREATE TABLE "tracker_positions" (
    "id" UUID NOT NULL,
    "tracker_id" TEXT NOT NULL,
    "time" TIMESTAMP(3) NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "altitude_m" DOUBLE PRECISION NOT NULL,
    "speed" DOUBLE PRECISION,
    "course_deg" DOUBLE PRECISION,
    "position_uncertainty_m" DOUBLE PRECISION NOT NULL,
    "sensor_used" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tracker_positions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tracker_positions_tracker_id_time_key" ON "tracker_positions"("tracker_id", "time");

