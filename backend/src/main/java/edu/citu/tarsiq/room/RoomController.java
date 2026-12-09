package edu.citu.tarsiq.room;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.room.dto.CreateRoomRequest;
import edu.citu.tarsiq.room.dto.JoinRoomRequest;
import edu.citu.tarsiq.room.dto.MyRoomsResponse;
import edu.citu.tarsiq.room.dto.RoomDetailResponse;
import edu.citu.tarsiq.room.dto.RoomSummaryResponse;
import edu.citu.tarsiq.room.dto.UpdateRoomRequest;
import edu.citu.tarsiq.room.RoomService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/rooms")
@RequiredArgsConstructor
public class RoomController {

    private final RoomService roomService;

    @PostMapping
    public ResponseEntity<RoomSummaryResponse> createRoom(
            @Valid @RequestBody CreateRoomRequest request,
            @AuthenticationPrincipal User user
    ) {
        RoomSummaryResponse response = roomService.createRoom(request, user.getEmail());
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/join")
    public ResponseEntity<RoomSummaryResponse> joinRoom(
            @Valid @RequestBody JoinRoomRequest request,
            @AuthenticationPrincipal User user
    ) {
        RoomSummaryResponse response = roomService.joinRoom(request, user.getEmail());
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping
    public ResponseEntity<MyRoomsResponse> getMyRooms(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(roomService.getMyRooms(user.getEmail()));
    }

    @GetMapping("/{roomId}")
    public ResponseEntity<RoomDetailResponse> getRoomById(
            @PathVariable Long roomId,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(roomService.getRoomById(roomId, user.getEmail()));
    }

    @PatchMapping("/{roomId}")
    public ResponseEntity<RoomDetailResponse> updateRoom(
            @PathVariable Long roomId,
            @Valid @RequestBody UpdateRoomRequest request,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(roomService.updateRoom(roomId, request, user.getEmail()));
    }

    @DeleteMapping("/{roomId}")
    public ResponseEntity<Void> deleteRoom(
            @PathVariable Long roomId,
            @AuthenticationPrincipal User user
    ) {
        roomService.deleteRoom(roomId, user.getEmail());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{roomId}/membership")
    public ResponseEntity<Void> leaveRoom(@PathVariable Long roomId, @AuthenticationPrincipal User user) {
        roomService.leaveRoom(roomId, user.getEmail());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{roomId}/members/{userId}")
    public ResponseEntity<Void> removeMember(
            @PathVariable Long roomId,
            @PathVariable Long userId,
            @AuthenticationPrincipal User user
    ) {
        roomService.removeMember(roomId, userId, user.getEmail());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{roomId}/members/{userId}/restore")
    public ResponseEntity<Void> restoreMember(
            @PathVariable Long roomId,
            @PathVariable Long userId,
            @AuthenticationPrincipal User user
    ) {
        roomService.restoreMember(roomId, userId, user.getEmail());
        return ResponseEntity.noContent().build();
    }
}
