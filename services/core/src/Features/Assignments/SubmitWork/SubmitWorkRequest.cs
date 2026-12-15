namespace QuestClass.Core.Features.Assignments.SubmitWork
{
    /// <summary>A hand-in as multipart/form-data: the answer, new files and the earlier files to keep.</summary>
    public sealed class SubmitWorkRequest
    {
        /// <summary>The answer typed in, at most 20 000 characters; optional when a file is attached.</summary>
        public string? Text { get; init; }

        /// <summary>New files (field <c>files</c>, repeated), each by the course file rules (types, 20 MB).</summary>
        public List<IFormFile>? Files { get; init; }

        /// <summary>Ids of files of the current hand-in to keep (field <c>keepFileIds</c>, repeated); the rest are dropped.</summary>
        public List<string>? KeepFileIds { get; init; }
    }
}
