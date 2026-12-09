import { toApiError } from '@/lib/httpClient';
import ErrorState from '@/components/ui/ErrorState';
import LoadingState from '@/components/ui/LoadingState';
import { ProctorTriageTab } from '@/features/attempts';
import { ProctorMaterialsTab, TestTakerMaterialsAndExams } from '@/features/materials';
import { NotificationsPage } from '@/features/notifications';
import { AiQuizStudioTab, ReviewPublishEditor } from '@/features/quizzes';
import ProctorParticipantsTab from '../components/ProctorParticipantsTab';
import ProctorRoomInsightsTab from '../components/ProctorRoomInsightsTab';
import ProctorRoomOverview from '../components/ProctorRoomOverview';
import ProctorRoomSettingsTab from '../components/ProctorRoomSettingsTab';
import RoomWorkspaceShell from '../components/RoomWorkspaceShell';
import TestTakerOptionalPracticeTab from '../components/TestTakerOptionalPracticeTab';
import TestTakerRoomOverview from '../components/TestTakerRoomOverview';
import { useRoomWorkspace } from '../hooks/useRoomWorkspace';

// ---------- Proctor tabs ----------

function ProctorWorkspaceSection({ workspace }) {
  switch (workspace.resolvedSection) {
    case 'participants':
      return (
        <ProctorParticipantsTab
          room={workspace.room}
          quizzes={workspace.quizzes}
          attempts={workspace.attempts}
          searchQuery={workspace.searchQuery}
        />
      );
    case 'materials':
      return (
        <ProctorMaterialsTab
          room={workspace.room}
          materials={workspace.materials}
          materialsLoading={workspace.materialsLoading}
          materialsError={workspace.materialsError}
          onRetryMaterials={workspace.refetchMaterials}
          searchQuery={workspace.searchQuery}
          onGenerateFromMaterial={workspace.handleGenerateFromMaterial}
          onOpenStudio={() => workspace.handleSelectSection('studio')}
        />
      );
    case 'studio':
      return (
        <AiQuizStudioTab
          room={workspace.room}
          materials={workspace.materials}
          quizzes={workspace.quizzes}
          quizzesLoading={workspace.quizzesLoading}
          searchQuery={workspace.searchQuery}
          preselectedMaterialId={workspace.preselectedMaterialId}
          onOpenEditor={workspace.handleOpenEditor}
          onGoToMaterials={() => workspace.handleSelectSection('materials')}
        />
      );
    case 'editor':
      return (
        <ReviewPublishEditor
          room={workspace.room}
          materials={workspace.materials}
          quizId={workspace.editingQuizId}
          onBackToStudio={() => workspace.handleSelectSection('studio')}
        />
      );
    case 'review-attempts':
      return (
        <ProctorTriageTab
          room={workspace.room}
          quizzes={workspace.quizzes}
          attempts={workspace.attempts}
          attemptsLoading={workspace.attemptsLoading}
          attemptsError={workspace.attemptsError}
          onRetryAttempts={workspace.refetchAttempts}
          searchQuery={workspace.searchQuery}
        />
      );
    case 'insights':
      return (
        <ProctorRoomInsightsTab
          room={workspace.room}
          quizzes={workspace.quizzes}
          attempts={workspace.attempts}
          onSelectSection={workspace.handleSelectSection}
        />
      );
    case 'notifications':
      return (
        <NotificationsPage
          room={workspace.room}
          attempts={workspace.attempts}
          materials={workspace.materials}
          quizzes={workspace.quizzes}
          onSelectSection={workspace.handleSelectSection}
        />
      );
    case 'room-settings':
      return <ProctorRoomSettingsTab room={workspace.room} />;
    case 'overview':
    default:
      return (
        <ProctorRoomOverview
          room={workspace.room}
          materials={workspace.materials}
          quizzes={workspace.quizzes}
          attempts={workspace.attempts}
          onSelectSection={workspace.handleSelectSection}
        />
      );
  }
}

// ---------- Test taker tabs ----------

function TestTakerWorkspaceSection({ workspace }) {
  switch (workspace.resolvedSection) {
    case 'exams':
    case 'materials':
      return (
        <TestTakerMaterialsAndExams
          room={workspace.room}
          mode={workspace.resolvedSection}
          materials={workspace.materials}
          materialsLoading={workspace.materialsLoading}
          materialsError={workspace.materialsError}
          onRetryMaterials={workspace.refetchMaterials}
          quizzes={workspace.quizzes}
          quizzesLoading={workspace.quizzesLoading}
          quizzesError={workspace.quizzesError}
          onRetryQuizzes={workspace.refetchQuizzes}
          attempts={workspace.attempts}
          searchQuery={workspace.searchQuery}
          selectedMaterialId={workspace.selectedMaterialId}
          onSelectMaterial={workspace.setSelectedMaterialId}
          onSelectSection={workspace.handleSelectSection}
        />
      );
    case 'optional-practice':
      return (
        <TestTakerOptionalPracticeTab room={workspace.room} materials={workspace.materials} />
      );
    case 'my-performance':
    case 'overview':
    default:
      return (
        <TestTakerRoomOverview
          room={workspace.room}
          materials={workspace.materials}
          quizzes={workspace.quizzes}
          attempts={workspace.attempts}
          onSelectSection={workspace.handleSelectSection}
          onOpenMaterialReader={workspace.handleOpenMaterialReader}
        />
      );
  }
}

// ---------- Page ----------

export default function RoomDetailPage({ initialSection = 'overview' }) {
  const workspace = useRoomWorkspace(initialSection);

  if (workspace.roomLoading) {
    return (
      <div className="mx-auto max-w-7xl p-6 md:p-10">
        <LoadingState message="Opening room workspace..." variant="cards" />
      </div>
    );
  }

  if (workspace.roomIsError || !workspace.room) {
    return (
      <div className="mx-auto max-w-7xl p-6 md:p-10">
        <ErrorState
          title="Could not open room"
          message={toApiError(workspace.roomError).message}
          actionLabel="Try again"
          onAction={() => workspace.refetchRoom()}
        />
      </div>
    );
  }

  const reviewBadgeCount = workspace.isProctor
    ? (workspace.attempts || []).filter(
        (attempt) =>
          attempt.triageStatus === 'NEEDS_WATCHING' ||
          Number(attempt.pendingManualGradeCount || 0) > 0
      ).length
    : 0;

  return (
    <RoomWorkspaceShell
      room={workspace.room}
      activeSection={workspace.resolvedSection}
      reviewBadgeCount={reviewBadgeCount}
      onSelectSection={workspace.handleSelectSection}
      searchQuery={workspace.searchQuery}
      onSearchChange={workspace.setSearchQuery}
      soonNotice={workspace.soonNotice}
    >
      {workspace.isProctor ? (
        <ProctorWorkspaceSection workspace={workspace} />
      ) : (
        <TestTakerWorkspaceSection workspace={workspace} />
      )}
    </RoomWorkspaceShell>
  );
}
