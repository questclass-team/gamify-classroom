namespace QuestClass.Core.Features.Groups.Rename
{
    /// <param name="Name">New group name, 1 to 100 characters after trimming, like when creating a group.</param>
    public sealed record RenameGroupRequest(string Name);
}
