using QuestClass.Core.Features.Users.ChangeRole;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Users.ChangeRole
{
    public sealed class ChangeUserRoleValidatorTests
    {
        private readonly ChangeUserRoleValidator _validator = new();

        [Theory]
        [InlineData("teacher")]
        [InlineData("student")]
        [InlineData("Teacher")]
        [InlineData(" STUDENT ")]
        public void Validate_WhenRoleIsTeacherOrStudent_ShouldPass(string role)
        {
            _validator.Validate(new ChangeUserRoleRequest(role)).IsValid.ShouldBeTrue();
        }

        [Theory]
        [InlineData("admin")]
        [InlineData("Admin")]
        [InlineData("nauczyciel")]
        [InlineData("")]
        [InlineData(null)]
        public void Validate_WhenRoleIsNotTeacherOrStudent_ShouldFail(string? role)
        {
            var result = _validator.Validate(new ChangeUserRoleRequest(role));

            var error = result.Errors.ShouldHaveSingleItem();
            error.PropertyName.ShouldBe("Role");
            error.ErrorMessage.ShouldBe("Role must be \"teacher\" or \"student\".");
        }
    }
}
