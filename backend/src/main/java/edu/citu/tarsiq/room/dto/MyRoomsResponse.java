package edu.citu.tarsiq.room.dto;

import java.util.List;

public record MyRoomsResponse(
        List<RoomSummaryResponse> proctoring,
        List<RoomSummaryResponse> joined
) {}
