using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Kokpit.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Kokpit.ListNotes
{
    /// <summary>The caller's own notes, in the order they were made.</summary>
    public sealed class ListNotesHandler
    {
        private readonly INoteRepository _noteRepository;
        private readonly IGroupRepository _groupRepository;

        public ListNotesHandler(
            INoteRepository noteRepository,
            IGroupRepository groupRepository)
        {
            _noteRepository = noteRepository;
            _groupRepository = groupRepository;
        }

        public async Task<Result<IReadOnlyList<NoteResponse>>> HandleAsync(
            KokpitCaller caller,
            CancellationToken cancellationToken = default)
        {
            var notes = await _noteRepository.GetAllAsync(caller.Id, cancellationToken);
            var groupNames = await _groupRepository.GetNamesOfCallerAsync(caller.Id, caller.Role, cancellationToken);

            return Result<IReadOnlyList<NoteResponse>>.Success(
                notes.Select(note => note.ToResponse(groupNames)).ToList());
        }
    }
}
