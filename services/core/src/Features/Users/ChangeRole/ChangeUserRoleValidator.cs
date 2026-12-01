using FluentValidation;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Users.ChangeRole
{
    public sealed class ChangeUserRoleValidator : AbstractValidator<ChangeUserRoleRequest>
    {
        public ChangeUserRoleValidator()
        {
            // The administrator role is never granted through the API (FR-05): it comes from the bootstrap list.
            RuleFor(request => request.Role)
                .Must(role => TryGetGrantableRole(role, out _))
                .WithMessage("Role must be \"teacher\" or \"student\".");
        }

        /// <summary>Teacher or student; the administrator role cannot be set here.</summary>
        public static bool TryGetGrantableRole(string? value, out Role role)
        {
            return RoleExtensions.TryParseApiName(value, out role) && role is Role.Teacher or Role.Student;
        }
    }
}
