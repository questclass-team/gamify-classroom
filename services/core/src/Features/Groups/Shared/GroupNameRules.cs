using FluentValidation;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Groups.Shared
{
    /// <summary>The group name rules shared by creating and renaming a group.</summary>
    public static class GroupNameRules
    {
        /// <summary>
        /// 1 to <see cref="Group.NameMaxLength"/> characters. The name is stored trimmed, so the limits apply to the
        /// trimmed value.
        /// </summary>
        public static IRuleBuilderOptions<T, string> ValidGroupName<T>(this IRuleBuilderInitial<T, string> ruleBuilder)
        {
            return ruleBuilder
                .Cascade(CascadeMode.Stop)
                .Must(name => !string.IsNullOrWhiteSpace(name))
                .WithMessage("Group name is required.")
                .Must(name => name.Trim().Length <= Group.NameMaxLength)
                .WithMessage($"Group name must not exceed {Group.NameMaxLength} characters.");
        }
    }
}
