package edu.citu.tarsiq.room;

import edu.citu.tarsiq.attempt.entity.TriageStatus;
import edu.citu.tarsiq.attempt.repository.AttemptRepository;
import edu.citu.tarsiq.auth.UserAccountService;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.common.exception.BadRequestException;
import edu.citu.tarsiq.common.exception.ConflictException;
import edu.citu.tarsiq.common.exception.ForbiddenException;
import edu.citu.tarsiq.common.exception.ResourceNotFoundException;
import edu.citu.tarsiq.material.MaterialService;
import edu.citu.tarsiq.material.repository.MaterialRepository;
import edu.citu.tarsiq.material.repository.StudyGuideRepository;
import edu.citu.tarsiq.quiz.QuizService;
import edu.citu.tarsiq.quiz.repository.QuizRepository;
import edu.citu.tarsiq.room.dto.CreateRoomRequest;
import edu.citu.tarsiq.room.dto.JoinRoomRequest;
import edu.citu.tarsiq.room.dto.MyRoomsResponse;
import edu.citu.tarsiq.room.dto.RoomDetailResponse;
import edu.citu.tarsiq.room.dto.RoomSummaryResponse;
import edu.citu.tarsiq.room.dto.UpdateRoomRequest;
import edu.citu.tarsiq.room.entity.Room;
import edu.citu.tarsiq.room.entity.RoomMember;
import edu.citu.tarsiq.room.entity.RoomRole;
import edu.citu.tarsiq.room.entity.RoomMemberStatus;
import edu.citu.tarsiq.room.repository.RoomMemberRepository;
import edu.citu.tarsiq.room.repository.RoomRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class RoomService {

    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final int JOIN_CODE_LENGTH = 6;
    private static final int MAX_CODE_ATTEMPTS = 10;

    private final RoomRepository roomRepository;
    private final RoomMemberRepository roomMemberRepository;
    private final UserAccountService userAccountService;
    private final RoomAccessGuard roomAccessGuard;
    private final RoomMapper roomMapper;
    private final QuizRepository quizRepository;
    private final AttemptRepository attemptRepository;
    private final MaterialRepository materialRepository;
    private final StudyGuideRepository studyGuideRepository;
    private final QuizService quizService;
    private final MaterialService materialService;
    private final SecureRandom secureRandom = new SecureRandom();

    @Transactional
    public RoomSummaryResponse createRoom(CreateRoomRequest request, String userEmail) {
        User proctor = userAccountService.requireByEmail(userEmail);
        String joinCode = generateUniqueJoinCode();
        String description = request.description() != null ? request.description().trim() : null;

        Room room = Room.builder()
                .title(request.title().trim())
                .description(description)
                .joinCode(joinCode)
                .proctor(proctor)
                .build();

        Room saved = roomRepository.saveAndFlush(room);
        return roomMapper.toSummary(saved, RoomRole.PROCTOR, 0L);
    }

    @Transactional
    public RoomSummaryResponse joinRoom(JoinRoomRequest request, String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        String normalizedCode = request.joinCode().trim().toUpperCase(Locale.ROOT);

        Room room = roomRepository.findByJoinCodeIgnoreCase(normalizedCode)
                .orElseThrow(() -> new ResourceNotFoundException("Room", "joinCode", normalizedCode));

        if (roomAccessGuard.isProctor(room, user)) {
            throw new BadRequestException("You are already the proctor of this room");
        }

        if (roomMemberRepository.existsByRoomIdAndUserId(room.getId(), user.getId())) {
            throw new ConflictException("You have already joined this room");
        }

        RoomMember existing = roomMemberRepository.findByRoomIdAndUserId(room.getId(), user.getId()).orElse(null);
        if (existing != null) {
            if (existing.getMembershipStatus() == RoomMemberStatus.KICKED) {
                throw new ForbiddenException("The room proctor removed your access. Contact them to restore it.");
            }
            existing.setMembershipStatus(RoomMemberStatus.ACTIVE);
            existing.setJoinedAt(java.time.Instant.now());
            roomMemberRepository.saveAndFlush(existing);
        } else {
            RoomMember member = RoomMember.builder()
                    .room(room)
                    .user(user)
                    .build();
            roomMemberRepository.saveAndFlush(member);
        }
        long memberCount = roomMemberRepository.countByRoomIdAndMembershipStatus(room.getId(), RoomMemberStatus.ACTIVE);
        return roomMapper.toSummary(room, RoomRole.TEST_TAKER, memberCount);
    }

    @Transactional(readOnly = true)
    public MyRoomsResponse getMyRooms(String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);

        List<RoomSummaryResponse> proctoring = roomRepository
                .findByProctorIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(room -> roomMapper.toSummary(
                        room,
                        RoomRole.PROCTOR,
                        roomMemberRepository.countByRoomIdAndMembershipStatus(room.getId(), RoomMemberStatus.ACTIVE),
                        quizRepository.countByRoomIdAndPublishedTrue(room.getId()),
                        quizRepository.countByRoomIdAndPublishedFalse(room.getId()),
                        attemptRepository.countByQuizRoomIdAndTriageStatus(room.getId(), TriageStatus.NEEDS_WATCHING),
                        0L
                ))
                .toList();

        List<RoomSummaryResponse> joined = roomMemberRepository
                .findByUserIdAndMembershipStatusOrderByJoinedAtDesc(user.getId(), RoomMemberStatus.ACTIVE)
                .stream()
                .map(RoomMember::getRoom)
                .map(room -> roomMapper.toSummary(
                        room,
                        RoomRole.TEST_TAKER,
                        roomMemberRepository.countByRoomIdAndMembershipStatus(room.getId(), RoomMemberStatus.ACTIVE),
                        quizRepository.countByRoomIdAndPublishedTrue(room.getId()),
                        0L,
                        0L,
                        attemptRepository.countByQuizRoomIdAndTestTakerId(room.getId(), user.getId())
                ))
                .toList();

        return new MyRoomsResponse(proctoring, joined);
    }

    @Transactional(readOnly = true)
    public RoomDetailResponse getRoomById(Long roomId, String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        Room room = roomAccessGuard.findRoomOrThrow(roomId);
        RoomRole myRole = roomAccessGuard.requireParticipantRole(room, user, "You do not have access to this room");

        List<RoomMember> members = myRole == RoomRole.PROCTOR
                ? roomMemberRepository.findByRoomIdOrderByJoinedAtAsc(roomId)
                : List.of();

        return roomMapper.toDetail(room, myRole, members);
    }

    @Transactional
    public RoomDetailResponse updateRoom(Long roomId, UpdateRoomRequest request, String userEmail) {
        User proctor = userAccountService.requireByEmail(userEmail);
        Room room = roomAccessGuard.findRoomOrThrow(roomId);
        roomAccessGuard.requireProctor(room, proctor, "Only the room proctor can update room settings");

        room.setTitle(request.title().trim());
        String trimmedDescription = request.description() != null ? request.description().trim() : null;
        room.setDescription(trimmedDescription != null && !trimmedDescription.isEmpty() ? trimmedDescription : null);

        Room saved = roomRepository.saveAndFlush(room);
        List<RoomMember> members = roomMemberRepository.findByRoomIdOrderByJoinedAtAsc(roomId);
        return roomMapper.toDetail(saved, RoomRole.PROCTOR, members);
    }

    @Transactional
    public void deleteRoom(Long roomId, String userEmail) {
        User proctor = userAccountService.requireByEmail(userEmail);
        Room room = roomAccessGuard.requireProctor(
                roomId,
                proctor,
                "Only the room proctor can delete this room"
        );

        studyGuideRepository.deleteByRoomId(roomId);

        quizRepository.findByRoomIdOrderByCreatedAtDesc(roomId).stream()
                .map(quiz -> quiz.getId())
                .toList()
                .forEach(quizId -> quizService.deleteQuiz(quizId, userEmail));

        materialRepository.findByRoomIdOrderByCreatedAtDesc(roomId).stream()
                .map(material -> material.getId())
                .toList()
                .forEach(materialId -> materialService.deleteMaterial(materialId, userEmail));

        roomMemberRepository.deleteAll(roomMemberRepository.findByRoomIdOrderByJoinedAtAsc(roomId));
        roomRepository.delete(room);
        roomRepository.flush();
    }

    @Transactional
    public void leaveRoom(Long roomId, String userEmail) {
        User user = userAccountService.requireByEmail(userEmail);
        Room room = roomAccessGuard.findRoomOrThrow(roomId);
        if (roomAccessGuard.isProctor(room, user)) {
            throw new BadRequestException("The room proctor cannot leave their own room");
        }
        RoomMember member = roomMemberRepository.findByRoomIdAndUserId(roomId, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Room membership", "roomId", roomId));
        if (member.getMembershipStatus() != RoomMemberStatus.ACTIVE) {
            throw new BadRequestException("You are not an active member of this room");
        }
        member.setMembershipStatus(RoomMemberStatus.LEFT);
    }

    @Transactional
    public void removeMember(Long roomId, Long userId, String userEmail) {
        User proctor = userAccountService.requireByEmail(userEmail);
        Room room = roomAccessGuard.requireProctor(roomId, proctor, "Only the room proctor can remove participants");
        if (room.getProctor().getId().equals(userId)) {
            throw new BadRequestException("The room proctor cannot be removed as a participant");
        }
        RoomMember member = roomMemberRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Room member", "userId", userId));
        if (member.getMembershipStatus() != RoomMemberStatus.ACTIVE) {
            throw new BadRequestException("This participant no longer has active room access");
        }
        member.setMembershipStatus(RoomMemberStatus.KICKED);
    }

    @Transactional
    public void restoreMember(Long roomId, Long userId, String userEmail) {
        User proctor = userAccountService.requireByEmail(userEmail);
        roomAccessGuard.requireProctor(roomId, proctor, "Only the room proctor can restore participants");
        RoomMember member = roomMemberRepository.findByRoomIdAndUserId(roomId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Room member", "userId", userId));
        if (member.getMembershipStatus() == RoomMemberStatus.ACTIVE) {
            throw new ConflictException("This participant already has room access");
        }
        if (member.getMembershipStatus() == RoomMemberStatus.LEFT) {
            throw new BadRequestException("Participants who voluntarily left must rejoin using the room code");
        }
        member.setMembershipStatus(RoomMemberStatus.ACTIVE);
        member.setJoinedAt(java.time.Instant.now());
    }

    private String generateUniqueJoinCode() {
        for (int attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
            StringBuilder sb = new StringBuilder(JOIN_CODE_LENGTH);
            for (int i = 0; i < JOIN_CODE_LENGTH; i++) {
                sb.append(CODE_ALPHABET.charAt(secureRandom.nextInt(CODE_ALPHABET.length())));
            }
            String candidate = sb.toString();
            if (!roomRepository.existsByJoinCode(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Unable to generate a unique room join code");
    }
}
