using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Kokpit.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Kokpit.UpdateNote
{
    /// <summary>The caller changes one of their notes or ticks it off.</summary>
    public sealed class UpdateNoteHandler
    {
        private readonly INoteRepository _noteRepository;
        private readonly IGroupRepository _groupRepository;
        private readonly NoteTargetCheck _noteTargetCheck;
        private readonly TimeProvider _timeProvider;

        public UpdateNoteHandler(
            INoteRepository noteRepository,
            IGroupRepository groupRepository,
            NoteTargetCheck noteTargetCheck,
            TimeProvider timeProvider)
        {
            _noteRepository = noteRepository;
            _groupRepository = groupRepository;
            _noteTargetCheck = noteTargetCheck;
            _timeProvider = timeProvider;
        }

        public async Task<Result<NoteResponse>> HandleAsync(
            KokpitCaller caller,
            Guid noteId,
            UpdateNoteRequest request,
            CancellationToken cancellationToken = default)
        {
            var groupNames = await _groupRepository.GetNamesOfCallerAsync(caller.Id, caller.Role, cancellationToken);

            return await _noteRepository.ChangeAsync(
                caller.Id,
                async () =>
                {
                    var note = await _noteRepository.GetAsync(caller.Id, noteId, cancellationToken);

                    if (note is null)
                    {
                        return Result<NoteResponse>.Failure(KokpitErrors.NoteNotFound());
                    }

                    var groupId = request.GroupId.IsSet ? request.GroupId.Value : note.GroupId;
                    var activityId = request.ActivityId.IsSet ? request.ActivityId.Value : note.ActivityId;
                    var date = request.Date.IsSet ? NoteRules.ParseDate(request.Date.Value) : note.Date;
                    var time = request.Time.IsSet ? NoteRules.ParseTime(request.Time.Value) : note.Time;
                    var error = NoteRules.CheckTime(date, time);

                    // A note of a group the caller has left can still be edited and ticked off, as long as it stays there.
                    if (error is null && (groupId != note.GroupId || activityId != note.ActivityId))
                    {
                        error = await _noteTargetCheck.FindErrorAsync(
                            caller,
                            groupNames,
                            groupId,
                            activityId,
                            cancellationToken);
                    }

                    if (error is not null)
                    {
                        return Result<NoteResponse>.Failure(error);
                    }

                    note.Text = request.Text.IsSet ? request.Text.Value!.Trim() : note.Text;
                    note.GroupId = groupId;
                    note.ActivityId = activityId;
                    note.Date = date;
                    note.Time = time;
                    note.Color = request.Color.IsSet ? request.Color.Value! : note.Color;
                    note.Done = request.Done.IsSet ? request.Done.Value!.Value : note.Done;
                    note.UpdatedAt = _timeProvider.GetUtcNow().ToDatabasePrecision();

                    return Result<NoteResponse>.Success(note.ToResponse(groupNames));
                },
                cancellationToken);
        }
    }
}
