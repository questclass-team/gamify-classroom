using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Kokpit.Shared
{
    public static class KokpitErrors
    {
        /// <summary>Also for someone else's note.</summary>
        public static Error NoteNotFound()
        {
            return Error.NotFound("Notes.NotFound", "The caller has no such note.");
        }

        public static Error TooManyNotes()
        {
            return Error.Conflict("Notes.LimitReached", $"A user has at most {Note.MaxPerUser} notes.");
        }

        /// <summary>Also for someone else's folder.</summary>
        public static Error FolderNotFound()
        {
            return Error.NotFound("Folders.NotFound", "The caller has no such folder.");
        }

        public static Error TooManyFolders()
        {
            return Error.Conflict("Folders.LimitReached", $"A user has at most {GroupFolder.MaxPerUser} folders.");
        }

        public static Error FolderNameTaken()
        {
            return Error.InvalidField("Name", "The caller already has a folder with this name.");
        }

        public static Error GroupNotInFolder()
        {
            return Error.NotFound("Folders.GroupNotFound", "The group is not in this folder.");
        }
    }
}
