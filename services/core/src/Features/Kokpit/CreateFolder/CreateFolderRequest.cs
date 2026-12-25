namespace QuestClass.Core.Features.Kokpit.CreateFolder
{
    /// <param name="Name">1–40 characters after trimming, unique among the caller's folders in any letter case.</param>
    /// <param name="Color">cobalt, iris, azure, lavender, rose or graphite.</param>
    /// <param name="GroupIds">The caller's groups to put in at once, taken out of their folders; may be left out.</param>
    public sealed record CreateFolderRequest(string? Name, string? Color, IReadOnlyList<Guid>? GroupIds);
}
