namespace QuestClass.Core.Common.Storage
{
    /// <summary>
    /// Uploaded files. A file is saved under a key the storage makes up (a folder and a random name), never under the
    /// name the client sent, so a crafted name cannot reach another path or overwrite another file.
    /// </summary>
    public interface IMediaStorage
    {
        /// <summary>Saves the content and returns its key, for example <c>activities/3f2a….pdf</c>.</summary>
        /// <param name="folder">One of the fixed folders of the service (<see cref="MediaFolders"/>).</param>
        /// <param name="extension">Lower-case extension without the dot, already checked by the caller.</param>
        /// <param name="content">The file's bytes.</param>
        /// <param name="cancellationToken">Cancels the copy; a partly written file is removed.</param>
        Task<string> SaveAsync(string folder, string extension, Stream content, CancellationToken cancellationToken = default);

        /// <summary>The stored file for reading, or null when the key is unknown or malformed.</summary>
        Stream? OpenRead(string key);

        /// <summary>Removes the file; a missing file is not an error.</summary>
        void Delete(string key);
    }

    public static class MediaFolders
    {
        public const string Activities = "activities";
        public const string Banners = "banners";
        public const string Submissions = "submissions";
    }
}
