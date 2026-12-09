package edu.citu.tarsiq.room;

import edu.citu.tarsiq.attempt.repository.AttemptRepository;
import edu.citu.tarsiq.auth.UserAccountService;
import edu.citu.tarsiq.auth.entity.Role;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.auth.repository.UserRepository;
import edu.citu.tarsiq.common.exception.BadRequestException;
import edu.citu.tarsiq.common.exception.ConflictException;
import edu.citu.tarsiq.common.exception.ForbiddenException;
import edu.citu.tarsiq.material.MaterialService;
import edu.citu.tarsiq.material.repository.MaterialRepository;
import edu.citu.tarsiq.material.repository.StudyGuideRepository;
import edu.citu.tarsiq.quiz.QuizService;
import edu.citu.tarsiq.quiz.repository.QuizRepository;
import edu.citu.tarsiq.room.dto.CreateRoomRequest;
import edu.citu.tarsiq.room.dto.JoinRoomRequest;
import edu.citu.tarsiq.room.dto.RoomDetailResponse;
import edu.citu.tarsiq.room.dto.RoomSummaryResponse;
import edu.citu.tarsiq.room.dto.UpdateRoomRequest;
import edu.citu.tarsiq.room.entity.Room;
import edu.citu.tarsiq.room.entity.RoomMember;
import edu.citu.tarsiq.room.entity.RoomMemberStatus;
import edu.citu.tarsiq.room.entity.RoomRole;
import edu.citu.tarsiq.room.repository.RoomMemberRepository;
import edu.citu.tarsiq.room.repository.RoomRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RoomServiceTest {

    @Mock
    private RoomRepository roomRepository;

    @Mock
    private RoomMemberRepository roomMemberRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private QuizRepository quizRepository;

    @Mock
    private AttemptRepository attemptRepository;

    @Mock
    private MaterialRepository materialRepository;

    @Mock
    private StudyGuideRepository studyGuideRepository;

    @Mock
    private QuizService quizService;

    @Mock
    private MaterialService materialService;

    private RoomService roomService;

    @BeforeEach
    void setUp() {
        roomService = new RoomService(
                roomRepository,
                roomMemberRepository,
                new UserAccountService(userRepository),
                new RoomAccessGuard(roomRepository, roomMemberRepository),
                new RoomMapper(),
                quizRepository,
                attemptRepository,
                materialRepository,
                studyGuideRepository,
                quizService,
                materialService
        );
    }

    @Test
    @DisplayName("Any user can create a room and becomes its PROCTOR with a 6-char join code")
    void createsRoomAsProctor() {
        User user = User.builder().id(1L).firstName("Ada").lastName("Lovelace")
                .email("ada@example.com").role(Role.USER).build();

        when(userRepository.findByEmail("ada@example.com")).thenReturn(Optional.of(user));
        when(roomRepository.existsByJoinCode(anyString())).thenReturn(false);
        when(roomRepository.saveAndFlush(any(Room.class))).thenAnswer(invocation -> {
            Room r = invocation.getArgument(0);
            r.setId(10L);
            return r;
        });

        RoomSummaryResponse response = roomService.createRoom(
                new CreateRoomRequest("Algorithms 101", "Midterm prep"),
                "ada@example.com"
        );

        assertEquals(10L, response.id());
        assertEquals("Algorithms 101", response.title());
        assertEquals(RoomRole.PROCTOR, response.myRole());
        assertNotNull(response.joinCode());
        assertEquals(6, response.joinCode().length());
    }

    @Test
    @DisplayName("Another user joins a room via code and becomes a TEST_TAKER")
    void joinsRoomAsTestTaker() {
        User proctor = User.builder().id(1L).firstName("Ada").lastName("Lovelace")
                .email("ada@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).firstName("Alan").lastName("Turing")
                .email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).title("Algorithms 101").joinCode("ABC234").proctor(proctor).build();

        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(roomRepository.findByJoinCodeIgnoreCase("ABC234")).thenReturn(Optional.of(room));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(false);
        when(roomMemberRepository.countByRoomIdAndMembershipStatus(10L, RoomMemberStatus.ACTIVE)).thenReturn(1L);

        RoomSummaryResponse response = roomService.joinRoom(
                new JoinRoomRequest("abc234"),
                "alan@example.com"
        );

        assertEquals(RoomRole.TEST_TAKER, response.myRole());
        assertNull(response.joinCode());
        assertEquals(1L, response.memberCount());
        verify(roomMemberRepository).saveAndFlush(any(RoomMember.class));
    }

    @Test
    @DisplayName("Proctor cannot join their own room as a test taker")
    void rejectsProctorJoiningOwnRoom() {
        User proctor = User.builder().id(1L).email("ada@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).joinCode("ABC234").proctor(proctor).build();

        when(userRepository.findByEmail("ada@example.com")).thenReturn(Optional.of(proctor));
        when(roomRepository.findByJoinCodeIgnoreCase("ABC234")).thenReturn(Optional.of(room));

        assertThrows(BadRequestException.class, () ->
                roomService.joinRoom(new JoinRoomRequest("ABC234"), "ada@example.com"));
    }

    @Test
    @DisplayName("Rejects joining the same room twice")
    void rejectsDuplicateJoin() {
        User proctor = User.builder().id(1L).email("ada@example.com").role(Role.USER).build();
        User taker = User.builder().id(2L).email("alan@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).joinCode("ABC234").proctor(proctor).build();

        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(roomRepository.findByJoinCodeIgnoreCase("ABC234")).thenReturn(Optional.of(room));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 2L)).thenReturn(true);

        assertThrows(ConflictException.class, () ->
                roomService.joinRoom(new JoinRoomRequest("ABC234"), "alan@example.com"));
    }

    @Test
    @DisplayName("Outsiders cannot view room details")
    void blocksOutsiderFromRoomDetail() {
        User proctor = User.builder().id(1L).email("ada@example.com").role(Role.USER).build();
        User outsider = User.builder().id(3L).email("outsider@example.com").role(Role.USER).build();
        Room room = Room.builder().id(10L).proctor(proctor).build();

        when(userRepository.findByEmail("outsider@example.com")).thenReturn(Optional.of(outsider));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));
        when(roomMemberRepository.existsByRoomIdAndUserId(10L, 3L)).thenReturn(false);

        assertThrows(ForbiddenException.class, () ->
                roomService.getRoomById(10L, "outsider@example.com"));
    }

    @Test
    @DisplayName("Proctor sees join code and member list in room details")
    void proctorSeesJoinCodeAndMembers() {
        User proctor = User.builder().id(1L).firstName("Ada").lastName("Lovelace").email("ada@example.com").build();
        User taker = User.builder().id(2L).firstName("Alan").lastName("Turing").email("alan@example.com").build();
        Room room = Room.builder().id(10L).title("Algorithms").joinCode("XYZ789").proctor(proctor).build();
        RoomMember member = RoomMember.builder().id(50L).room(room).user(taker).build();

        when(userRepository.findByEmail("ada@example.com")).thenReturn(Optional.of(proctor));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));
        when(roomMemberRepository.findByRoomIdOrderByJoinedAtAsc(10L)).thenReturn(List.of(member));

        RoomDetailResponse detail = roomService.getRoomById(10L, "ada@example.com");

        assertEquals(RoomRole.PROCTOR, detail.myRole());
        assertEquals("XYZ789", detail.joinCode());
        assertEquals(1, detail.members().size());
        assertEquals("alan@example.com", detail.members().get(0).email());
    }

    @Test
    @DisplayName("Proctor can update room title and description and persist to repository")
    void proctorUpdatesRoomSettings() {
        User proctor = User.builder().id(1L).firstName("Ada").lastName("Lovelace").email("ada@example.com").build();
        Room room = Room.builder().id(10L).title("Old Title").description("Old Desc").joinCode("XYZ789").proctor(proctor).build();

        when(userRepository.findByEmail("ada@example.com")).thenReturn(Optional.of(proctor));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));
        when(roomRepository.saveAndFlush(any(Room.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(roomMemberRepository.findByRoomIdOrderByJoinedAtAsc(10L)).thenReturn(List.of());

        RoomDetailResponse updated = roomService.updateRoom(
                10L,
                new UpdateRoomRequest("  New Room Title  ", "  Updated description  "),
                "ada@example.com"
        );

        assertEquals("New Room Title", updated.title());
        assertEquals("Updated description", updated.description());
        verify(roomRepository).saveAndFlush(room);
    }

    @Test
    @DisplayName("Non-proctor cannot update room settings")
    void rejectsNonProctorRoomUpdate() {
        User proctor = User.builder().id(1L).email("ada@example.com").build();
        User taker = User.builder().id(2L).email("alan@example.com").build();
        Room room = Room.builder().id(10L).title("Algorithms").proctor(proctor).build();

        when(userRepository.findByEmail("alan@example.com")).thenReturn(Optional.of(taker));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));

        assertThrows(ForbiddenException.class, () ->
                roomService.updateRoom(10L, new UpdateRoomRequest("Hacked Title", null), "alan@example.com"));
        verify(roomRepository, never()).saveAndFlush(any(Room.class));
    }

    @Test
    @DisplayName("Proctor deleting a room removes study guides, quizzes, materials, and members before deleting the room")
    void proctorDeletesRoomIncludingStudyGuides() {
        User proctor = User.builder().id(1L).email("ada@example.com").build();
        Room room = Room.builder().id(10L).title("Algorithms").proctor(proctor).build();

        when(userRepository.findByEmail("ada@example.com")).thenReturn(Optional.of(proctor));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));
        when(quizRepository.findByRoomIdOrderByCreatedAtDesc(10L)).thenReturn(List.of());
        when(materialRepository.findByRoomIdOrderByCreatedAtDesc(10L)).thenReturn(List.of());
        when(roomMemberRepository.findByRoomIdOrderByJoinedAtAsc(10L)).thenReturn(List.of());

        roomService.deleteRoom(10L, "ada@example.com");

        verify(studyGuideRepository).deleteByRoomId(10L);
        verify(roomMemberRepository).deleteAll(List.of());
        verify(roomRepository).delete(room);
        verify(roomRepository).flush();
    }

    @Test
    @DisplayName("Proctor cannot restore a participant who voluntarily LEFT, but can restore a KICKED participant")
    void restoreMemberRejectsLeftButAllowsKicked() {
        User proctor = User.builder().id(1L).email("ada@example.com").build();
        User leftUser = User.builder().id(2L).email("left@example.com").build();
        User kickedUser = User.builder().id(3L).email("kicked@example.com").build();
        Room room = Room.builder().id(10L).title("Algorithms").proctor(proctor).build();

        RoomMember leftMember = RoomMember.builder()
                .room(room).user(leftUser).membershipStatus(edu.citu.tarsiq.room.entity.RoomMemberStatus.LEFT).build();
        RoomMember kickedMember = RoomMember.builder()
                .room(room).user(kickedUser).membershipStatus(edu.citu.tarsiq.room.entity.RoomMemberStatus.KICKED).build();

        when(userRepository.findByEmail("ada@example.com")).thenReturn(Optional.of(proctor));
        when(roomRepository.findById(10L)).thenReturn(Optional.of(room));
        when(roomMemberRepository.findByRoomIdAndUserId(10L, 2L)).thenReturn(Optional.of(leftMember));
        when(roomMemberRepository.findByRoomIdAndUserId(10L, 3L)).thenReturn(Optional.of(kickedMember));

        assertThrows(BadRequestException.class, () -> roomService.restoreMember(10L, 2L, "ada@example.com"));
        assertEquals(edu.citu.tarsiq.room.entity.RoomMemberStatus.LEFT, leftMember.getMembershipStatus());

        roomService.restoreMember(10L, 3L, "ada@example.com");
        assertEquals(edu.citu.tarsiq.room.entity.RoomMemberStatus.ACTIVE, kickedMember.getMembershipStatus());
    }
}
