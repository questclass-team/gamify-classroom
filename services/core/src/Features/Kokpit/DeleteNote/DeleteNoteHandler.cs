using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Kokpit.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Kokpit.DeleteNote
{
    /// <summary>The caller deletes one of their notes.</summary>
    public sealed class DeleteNoteHandler
    {
        private readonly INoteRepository _noteRepository;

        public DeleteNoteHandler(INoteRepository noteRepository)
        {
            _noteRepository = noteRepository;
        }

        public Task<Result> HandleAsync(
            KokpitCaller caller,
            Guid noteId,
            CancellationToken cancellationToken = default)
        {
            return _noteRepository.ChangeAsync(
                caller.Id,
                async () =>
                {
                    var note = await _noteRepository.GetAsync(caller.Id, noteId, cancellationToken);

                    if (note is null)
                    {
                        return Result.Failure(KokpitErrors.NoteNotFound());
                    }

                    _noteRepository.Remove(note);

                    return Result.Success();
                },
                cancellationToken);
        }
    }
}
