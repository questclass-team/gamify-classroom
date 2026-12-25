using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Kokpit.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Kokpit.CreateNote
{
    /// <summary>The caller writes a new note.</summary>
    public sealed class CreateNoteHandler
    {
        private readonly INoteRepository _noteRepository;
        private readonly IGroupRepository _groupRepository;
        private readonly NoteTargetCheck _noteTargetCheck;
        private readonly TimeProvider _timeProvider;

        public CreateNoteHandler(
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
            CreateNoteRequest request,
            CancellationToken cancellationToken = default)
        {
            var date = NoteRules.ParseDate(request.Date);
            var time = NoteRules.ParseTime(request.Time);
            var groupNames = await _groupRepository.GetNamesOfCallerAsync(caller.Id, caller.Role, cancellationToken);
            var error = NoteRules.CheckTime(date, time) ?? await _noteTargetCheck.FindErrorAsync(
                caller,
                groupNames,
                request.GroupId,
                request.ActivityId,
                cancellationToken);

            if (error is not null)
            {
                return Result<NoteResponse>.Failure(error);
            }

            return await _noteRepository.ChangeAsync(
                caller.Id,
                async () =>
                {
                    if (await _noteRepository.CountAsync(caller.Id, cancellationToken) >= Note.MaxPerUser)
                    {
                        return Result<NoteResponse>.Failure(KokpitErrors.TooManyNotes());
                    }

                    var now = _timeProvider.GetUtcNow().ToDatabasePrecision();
                    var note = new Note
                    {
                        OwnerId = caller.Id,
                        Text = request.Text!.Trim(),
                        GroupId = request.GroupId,
                        ActivityId = request.ActivityId,
                        Date = date,
                        Time = time,
                        Color = request.Color!,
                        CreatedAt = now,
                        UpdatedAt = now
                    };
                    _noteRepository.Add(note);

                    return Result<NoteResponse>.Success(note.ToResponse(groupNames));
                },
                cancellationToken);
        }
    }
}
